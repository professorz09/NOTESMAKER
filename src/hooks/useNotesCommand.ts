import { useCallback, useRef, useState, type MutableRefObject } from 'react';
import {
  planNotesCommand,
  answerFromNotes,
  editNotesPart,
  onePagerPart,
  checkCoverage,
  patchCoverage,
  type NotesAnswer,
} from '../services/ai/notesCommand';
import {
  parseNotes,
  listHeadings,
  notesAsText,
  stashMedia,
  restoreMedia,
  groupTopLevel,
  packChunks,
  sectionHtmlAt,
  replaceNodes,
  countWords,
} from '../utils/notesCommandDom';
import { mapWithConcurrency } from '../utils/concurrency';
import { sanitizeHtml } from '../utils/sanitize';
import { safeSaveDraft } from '../utils/editorUtils';

// A note up to this size is edited in one call; bigger ones are split into
// parts of about this size so each part's output fits the model's limit.
const PART_CHARS = 40000;
const PART_CONCURRENCY = 4;
// Questions only need the text; very long notes are cut at this size.
const ANSWER_TEXT_CHARS = 300000;

export type NotesCommandResult =
  | { kind: 'answer'; question: string; answer: NotesAnswer }
  | {
      kind: 'edit';
      instruction: string;
      label: string;
      html: string;
      beforeWords: number;
      afterWords: number;
      scopeNote: string;
      warning: string;
      // One-pager only: what the fact check found and fixed.
      coverage: string;
    };

interface Props {
  getCleanHtml: () => string;
  isResettingRef: MutableRefObject<boolean>;
  setGeneratedHtml: (html: string | null) => void;
  pushToHistory: (content: string) => void;
}

export function useNotesCommand({ getCleanHtml, isResettingRef, setGeneratedHtml, pushToHistory }: Props) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [result, setResult] = useState<NotesCommandResult | null>(null);
  const [error, setError] = useState('');
  const [model, setModel] = useState('gemini-3.8-flash');
  const [grounded, setGrounded] = useState(false);
  // The notes the pending edit was made from — Apply refuses if the notes
  // changed meanwhile, so a preview never overwrites newer work.
  const baseHtmlRef = useRef('');
  const runIdRef = useRef(0);

  const run = useCallback(async (instruction: string) => {
    const ask = instruction.trim();
    if (!ask || busy) return;
    const base = getCleanHtml();
    if (!base.trim()) return;
    const runId = ++runIdRef.current;
    const stale = () => runId !== runIdRef.current || isResettingRef.current;
    setBusy(true);
    setResult(null);
    setError('');
    setProgress('Samajh raha hoon kya karna hai…');
    try {
      const doc = parseNotes(base);
      const headings = listHeadings(doc);
      const plan = await planNotesCommand(ask, headings);
      if (stale()) return;

      if (plan.mode === 'answer') {
        setProgress('Notes me dhundh raha hoon…');
        const answer = await answerFromNotes(notesAsText(doc).slice(0, ANSWER_TEXT_CHARS), ask, model, grounded);
        if (stale()) return;
        setResult({ kind: 'answer', question: ask, answer });
        return;
      }

      const stash = stashMedia(doc);
      const outline = headings.map(h => `${'  '.repeat(h.level - 1)}${h.text}`).join('\n') || '(no headings)';
      let warning = '';
      let scopeNote = 'Poore notes';
      let coverage = '';

      if (plan.style === 'onepager') {
        // Whole notes, so material added since the last one-pager is folded
        // into the card too. Each part is condensed, then checked fact by
        // fact against its source, then patched if anything was dropped or
        // invented.
        const parts = packChunks(groupTopLevel(doc), PART_CHARS);
        scopeNote = 'Poore notes · one-pager';
        setProgress('Compact one-pager bana raha hoon…');
        const outs: string[] = new Array(parts.length).fill('');
        let restored = 0;
        let removed = 0;
        let unchecked = 0;
        let empty = 0;
        let done = 0;
        await mapWithConcurrency(parts.length, PART_CONCURRENCY, async idx => {
          const src = parts[idx];
          const r = await onePagerPart({ html: src, index: idx, total: parts.length }, ask, model);
          if (r.truncated) warning = 'Jawab beech me kat gaya ho sakta hai — apply karne se pehle end check kar lo.';
          if (stale()) return;
          if (!r.html.trim()) { outs[idx] = src; empty++; return; }
          let html = sanitizeHtml(r.html);
          setProgress('Check kar raha hoon koi fact chhoota ya extra to nahi juda…');
          const report = await checkCoverage(notesAsText(parseNotes(src)), notesAsText(parseNotes(html)), model);
          if (stale()) return;
          if (report.checked && (report.missing.length || report.added.length)) {
            try {
              const fixed = await patchCoverage(html, report, model);
              if (fixed.trim()) {
                html = sanitizeHtml(fixed);
                restored += report.missing.length;
                removed += report.added.length;
              } else unchecked++;
            } catch { unchecked++; }
          } else if (!report.checked) unchecked++;
          outs[idx] = html;
          done++;
          if (!stale() && parts.length > 1) setProgress(`${done}/${parts.length} hisse ho gaye…`);
        });
        if (stale()) return;
        if (empty) warning = `${empty} hissa waisa hi chhoda, AI ne kuch nahi lautaya.`;
        const fixes = [
          restored ? `${restored} chhoote facts wapas jode` : '',
          removed ? `${removed} extra baatein hatayi` : '',
        ].filter(Boolean).join(', ');
        coverage = unchecked
          ? `Fact check ${unchecked} hisse me nahi ho paya — apply se pehle ek baar dekh lo.${fixes ? ` Baaki me ${fixes}.` : ''}`
          : fixes ? `Fact check: ${fixes}.` : 'Fact check: sab facts mile, kuch extra nahi juda.';
        doc.innerHTML = outs.join('\n');
      } else if (plan.scope === 'sections') {
        // Sections named in the request, minus any that sit inside another
        // named section (that one already covers them).
        const picked = plan.sections
          .sort((a, b) => a - b)
          .map(i => ({ i, sec: sectionHtmlAt(doc, i) }))
          .filter((x): x is { i: number; sec: NonNullable<ReturnType<typeof sectionHtmlAt>> } => !!x.sec);
        const kept: typeof picked = [];
        for (const p of picked) {
          if (!kept.some(k => k.sec.nodes.some(n => n === p.sec.nodes[0] || n.contains(p.sec.nodes[0])))) kept.push(p);
        }
        scopeNote = kept.map(k => headings[k.i]?.text).filter(Boolean).join(', ');
        setProgress(kept.length > 1 ? `${kept.length} sections badal raha hoon…` : 'Section badal raha hoon…');
        const outs: string[] = new Array(kept.length).fill('');
        let done = 0;
        await mapWithConcurrency(kept.length, PART_CONCURRENCY, async idx => {
          const r = await editNotesPart({ html: kept[idx].sec.html, index: 0, total: 1 }, ask, outline, model, grounded);
          if (r.truncated) warning = 'Jawab beech me kat gaya ho sakta hai — apply karne se pehle end check kar lo.';
          outs[idx] = r.html;
          done++;
          if (!stale() && kept.length > 1) setProgress(`${done}/${kept.length} sections ho gaye…`);
        });
        if (stale()) return;
        kept.forEach((k, idx) => {
          if (outs[idx].trim()) replaceNodes(k.sec.nodes, sanitizeHtml(outs[idx]));
        });
      } else {
        const parts = packChunks(groupTopLevel(doc), PART_CHARS);
        setProgress(parts.length > 1 ? `Notes ${parts.length} hisson me badal raha hoon…` : 'Notes badal raha hoon…');
        const outs: string[] = new Array(parts.length).fill('');
        let done = 0;
        let empty = 0;
        await mapWithConcurrency(parts.length, PART_CONCURRENCY, async idx => {
          const r = await editNotesPart({ html: parts[idx], index: idx, total: parts.length }, ask, outline, model, grounded);
          if (r.truncated) warning = 'Jawab beech me kat gaya ho sakta hai — apply karne se pehle end check kar lo.';
          // An empty reply keeps that part as it was rather than deleting it.
          if (r.html.trim()) outs[idx] = sanitizeHtml(r.html);
          else { outs[idx] = parts[idx]; empty++; }
          done++;
          if (!stale() && parts.length > 1) setProgress(`${done}/${parts.length} hisse ho gaye…`);
        });
        if (stale()) return;
        if (empty) warning = `${empty} hissa waisa hi chhoda, AI ne kuch nahi lautaya.`;
        doc.innerHTML = outs.join('\n');
      }

      restoreMedia(doc, stash);
      const html = doc.innerHTML;
      baseHtmlRef.current = base;
      setResult({
        kind: 'edit',
        instruction: ask,
        label: plan.label || ask,
        html,
        beforeWords: countWords(base),
        afterWords: countWords(html),
        scopeNote,
        warning,
        coverage,
      });
    } catch (e) {
      if (stale()) return;
      const msg = e instanceof Error ? e.message : '';
      setError(msg ? `AI se jawab nahi aaya: ${msg}` : 'AI se jawab nahi aaya, dobara try karo.');
    } finally {
      if (runId === runIdRef.current) { setBusy(false); setProgress(''); }
    }
  }, [busy, getCleanHtml, isResettingRef, model, grounded]);

  // Puts the reviewed version in place as one undo step.
  const apply = useCallback((): 'applied' | 'changed' | 'none' => {
    if (!result || result.kind !== 'edit') return 'none';
    const now = getCleanHtml();
    if (now !== baseHtmlRef.current) return 'changed';
    // Same pattern as the table of contents: a new generatedHtml syncs into
    // the editor and triggers the note's normal autosave.
    pushToHistory(now);
    setGeneratedHtml(result.html);
    pushToHistory(result.html);
    safeSaveDraft(result.html);
    setResult(null);
    return 'applied';
  }, [result, getCleanHtml, pushToHistory, setGeneratedHtml]);

  const discard = useCallback(() => { setResult(null); setError(''); }, []);

  const cancel = useCallback(() => {
    runIdRef.current++;
    setBusy(false);
    setProgress('');
  }, []);

  const close = useCallback(() => {
    cancel();
    setResult(null);
    setError('');
    setOpen(false);
  }, [cancel]);

  return { open, setOpen, close, busy, progress, result, error, run, apply, discard, cancel, model, setModel, grounded, setGrounded };
}
