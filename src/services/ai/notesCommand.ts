import { ThinkingLevel } from '@google/genai';
import { createAIClient, cleanHtmlOutput, NOTES_GEN_CONFIG, withGoogleSearch } from './client';
import type { NotesHeading } from '../../utils/notesCommandDom';

// The whole-notes AI Search: the student types anything — a question
// ("Article 21 kahan hai?") or a command ("notes ko compact karo",
// "sirf 2nd topic ko table bana do", "Hindi me kar do") — and a small,
// fast planning call decides which of the two it is and which part of the
// notes it touches. Questions get an answer that points to sections;
// commands produce a new version of the notes that the student reviews
// before it replaces anything.

const PLAN_MODEL = 'gemini-3.1-flash-lite';

export interface NotesCommandPlan {
  mode: 'answer' | 'edit';
  scope: 'all' | 'sections';
  sections: number[];
  label: string;
  // 'onepager' = rewrite into the dense one-pager layout, keeping every fact
  // and adding none (checked by a second call afterwards).
  style: 'normal' | 'onepager';
}

const PLAN_CONFIG = {
  maxOutputTokens: 1024,
  thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
} as const;

// Words that mark a request as a question/search even if the model call
// fails — the safe default, since an answer changes nothing.
const QUESTION_RE = /\?|\b(kya|kahan|kaha|kaun|kab|kyun|kyon|kitna|kitne|batao|bata|dhundo|dhoondo|find|search|where|what|which|who|when|why|how many|is there|hai kya)\b/i;

const ONE_PAGER_RE = /one[\s-]?pager|one[\s-]?page|ek\s*page|1[\s-]?page|compact\s*style/i;

export const fallbackPlan = (instruction: string): NotesCommandPlan => {
  const onePager = ONE_PAGER_RE.test(instruction);
  return {
    mode: onePager ? 'edit' : QUESTION_RE.test(instruction) ? 'answer' : 'edit',
    scope: 'all',
    sections: [],
    label: '',
    style: onePager ? 'onepager' : 'normal',
  };
};

export const parsePlan = (text: string, headingCount: number, instruction: string): NotesCommandPlan => {
  const m = /\{[\s\S]*\}/.exec(text || '');
  if (!m) return fallbackPlan(instruction);
  try {
    const raw = JSON.parse(m[0]) as Partial<{ mode: string; scope: string; sections: unknown; label: string; style: string }>;
    const fb = fallbackPlan(instruction);
    // The one-pager words are unambiguous; they win over the model's guess.
    const style = fb.style === 'onepager' || raw.style === 'onepager' ? 'onepager' : 'normal';
    const mode = style === 'onepager' ? 'edit' : raw.mode === 'edit' ? 'edit' : raw.mode === 'answer' ? 'answer' : fb.mode;
    const sections = Array.isArray(raw.sections)
      ? Array.from(new Set(raw.sections.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n < headingCount)))
      : [];
    const scope = raw.scope === 'sections' && sections.length ? 'sections' : 'all';
    return { mode, scope, sections: scope === 'sections' ? sections : [], label: typeof raw.label === 'string' ? raw.label.slice(0, 80) : '', style };
  } catch {
    return fallbackPlan(instruction);
  }
};

export const planNotesCommand = async (instruction: string, headings: NotesHeading[]): Promise<NotesCommandPlan> => {
  const outline = headings.length
    ? headings.map(h => `${h.index}. ${'  '.repeat(h.level - 1)}${h.text}`).join('\n')
    : '(no headings)';
  const prompt = `
You route a request a student typed into the search box of their notes app.

Outline of their notes (number. heading):
${outline}

Request: "${instruction}"

Decide:
- "mode": "answer" if they want to find, look up, ask about or check something in the notes (nothing should change). "edit" if they want the notes changed in any way (compact, shorten, summarize, expand, rewrite, simplify, translate, reformat, make a table, add something, remove something, fix, reorder…). Hindi/Hinglish counts the same ("compact karo", "chota karo", "table bana do" = edit; "kahan hai", "kya likha hai" = answer).
- "scope": "sections" only if the request clearly names particular headings or topics; otherwise "all".
- "sections": the outline numbers it names when scope is "sections" (include just the headings named, not their children), else [].
- "label": 2-5 words describing the action, in the request's own language.
- "style": "onepager" if they ask for one-pager / one-page / compact-style notes (dense single-page layout), else "normal".

Reply with JSON only: {"mode":"…","scope":"…","sections":[…],"label":"…","style":"…"}
`;
  try {
    const ai = createAIClient();
    const res = await ai.models.generateContent({ model: PLAN_MODEL, contents: prompt, config: PLAN_CONFIG });
    return parsePlan(res.text || '', headings.length, instruction);
  } catch {
    return fallbackPlan(instruction);
  }
};

export interface NotesAnswer {
  answerHtml: string;
  headings: string[];
}

export const answerFromNotes = async (
  notesText: string,
  question: string,
  modelName: string,
  grounded: boolean,
): Promise<NotesAnswer> => {
  const prompt = `
You answer a student's question about their own notes, given below as text
(lines starting with # are headings).

<notes>
${notesText}
</notes>

Question: "${question}"

Rules:
- Answer from the notes. Quote the exact relevant line(s) where that helps.
- If the notes don't cover it, say so plainly${grounded ? ', then give the correct current fact from live search, marked as not from the notes' : ''}.
- Reply in the language and script of the question (Hinglish question → Hinglish answer).
- Keep it short: a few sentences or bullets.

Output exactly this format and nothing else:
ANSWER:
<the answer as simple HTML: <p>, <ul><li>, <strong>>
SECTIONS:
<one heading per line, copied exactly from the notes, for each section the answer comes from; nothing if none>
`;
  const ai = createAIClient();
  const res = await ai.models.generateContent({
    model: modelName,
    contents: prompt,
    config: withGoogleSearch({ maxOutputTokens: 8192, thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }, grounded),
  });
  return parseAnswer(res.text || '');
};

export const parseAnswer = (text: string): NotesAnswer => {
  const body = cleanHtmlOutput(text);
  const sIdx = body.search(/^\s*SECTIONS:\s*$/m);
  const answerPart = (sIdx >= 0 ? body.slice(0, sIdx) : body).replace(/^\s*ANSWER:\s*/i, '').trim();
  const headings = sIdx >= 0
    ? body.slice(sIdx).replace(/^\s*SECTIONS:\s*/i, '').split('\n')
        .map(l => l.replace(/^[\s\-*#\d.]+/, '').trim())
        .filter(l => l.length > 0 && l.length < 200)
        .slice(0, 8)
    : [];
  return { answerHtml: answerPart || '<p>No answer came back — try asking another way.</p>', headings };
};

export interface EditPart {
  html: string;
  index: number;
  total: number;
}

// One part of the notes, edited per the instruction. A long note is split
// into parts that are edited in parallel; each part is told where it sits so
// numbering and "compact the whole thing" stay consistent across parts.
export const editNotesPart = async (
  part: EditPart,
  instruction: string,
  outline: string,
  modelName: string,
  grounded: boolean,
): Promise<{ html: string; truncated: boolean }> => {
  const whereLine = part.total > 1
    ? `This is part ${part.index + 1} of ${part.total} of the notes (the other parts are edited separately with the same instruction). Apply the instruction to THIS part only, as it applies to the whole notes. Do not add an intro or a conclusion that belongs to the whole document unless this part already has one.`
    : 'This is the whole of the notes.';
  const prompt = `
Role: Senior editor of a student's study notes, executing one request literally.

Request: "${instruction}"

Outline of the full notes, for context:
${outline}

${whereLine}

Notes HTML to edit:
${part.html}

Rules:
- THE REQUEST IS THE ONLY SPEC. Do exactly what it asks, even if that changes length, structure or format completely. Hindi/Hinglish requests mean the same as English ones ("compact karo" = make it compact, "chota karo" = shorten, "table bana do" = make tables, "simple karo" = simpler words).
- "compact / short / concise": keep every important fact, number, date, name, article and example; cut repetition, filler and long explanations; prefer tight bullets and tables. The result must be clearly shorter.
- Keep everything the request does not ask to change: facts stay correct, headings and numbering stay unless the request restructures them, and the language stays the same unless asked to translate.
- Keep <img data-nm-img="…"> tags and <span data-nm-svg="…"> placeholders exactly as they are (they stand for images and diagrams) unless the request says to remove them.
- Keep existing class names (note-box, flowchart-container, upsc-qa-block…) on content you keep.
${grounded ? '- You have live Google Search: where a fact is out of date, correct it with the current, correctly dated fact.' : ''}

Output: the edited HTML for this part only. No commentary, no markdown fences.
`;
  const ai = createAIClient();
  const res = await ai.models.generateContent({
    model: modelName,
    contents: prompt,
    config: withGoogleSearch(NOTES_GEN_CONFIG, grounded),
  });
  const finish = String(res.candidates?.[0]?.finishReason || '');
  return { html: cleanHtmlOutput(res.text || ''), truncated: finish === 'MAX_TOKENS' };
};

// --- Compact one-pager ---------------------------------------------------
// Rewrites the student's own notes into the dense one-pager layout (the
// same .one-pager-card classes the One Pager generator uses, styled in the
// editor and in both exports). The content must stay exactly the same: every
// fact kept, nothing new added — only written tighter, with tables wherever
// items share attributes. A second call then checks the result against the
// original and a third puts back anything missing / takes out anything added.

export const onePagerPart = async (
  part: EditPart,
  instruction: string,
  modelName: string,
): Promise<{ html: string; truncated: boolean }> => {
  const whereLine = part.total > 1
    ? `This is part ${part.index + 1} of ${part.total} of the notes; the other parts are done separately. Make one card for THIS part only.`
    : 'This is the whole of the notes.';
  const prompt = `
Role: Expert note-condenser. Rewrite a student's own notes into ultra-compact one-pager notes.

Student's request: "${instruction}"
${whereLine}

Source notes HTML:
${part.html}

THE THREE LAWS (they override everything else):
1. KEEP EVERY FACT. Every name, number, date, year, article, section, case, scheme, committee, place, definition, cause, effect, example, comparison and exception in the source must appear in your output. If in doubt, keep it.
2. ADD NOTHING. No fact, example, number, heading topic or opinion that is not in the source — not even a true one you know. No intro, no conclusion, no "exam tip" unless the source has it.
3. SAME CONTENT, LESS SPACE. Only the wording and layout change: cut filler, connectives and repetition; merge points that say the same thing; turn sentences into short bullets; put anything with 2+ items sharing the same attributes (dates/events, scheme/year/ministry, type/feature, A vs B) into a table.

Layout (the app styles these classes; no inline styles):
<div class="one-pager-card">
  <div class="op-header"><h2 class="op-title">[the notes' own title]</h2><div class="op-meta">[subject • 2-4 words, from the source]</div></div>
  <div class="op-grid">
    <div class="op-col"> sections… </div>
    <div class="op-col"> sections… </div>
  </div>
</div>
Section: <div class="op-section"><h4 class="op-section-title">[short title from the source's own headings]</h4> then <ul class="op-list"><li>…</li></ul> and/or <table class="op-table"><thead>…</thead><tbody>…</tbody></table></div>
A table too wide for a column goes after the op-grid, still inside the card.
- Bullets: 4-12 words, one fact each, <strong> on the specific bit (number, year, name).
- Keep the source's language and script.
- Keep <img data-nm-img="…"> tags and <span data-nm-svg="…"> placeholders, each in the section it belongs to.
- If the source already holds a one-pager card plus other material (notes added later), fold that material into the card's matching sections, or new sections, so there is still one card.
- Aim for one printed page. If the facts need more room, it may run longer — dropping a fact is never acceptable.

Output: only the HTML, starting with <div class="one-pager-card">. No commentary, no markdown fences.
`;
  const ai = createAIClient();
  const res = await ai.models.generateContent({ model: modelName, contents: prompt, config: NOTES_GEN_CONFIG });
  const finish = String(res.candidates?.[0]?.finishReason || '');
  return { html: cleanHtmlOutput(res.text || ''), truncated: finish === 'MAX_TOKENS' };
};

export interface CoverageReport { missing: string[]; added: string[]; checked: boolean }

export const parseCoverage = (text: string): CoverageReport => {
  const m = /\{[\s\S]*\}/.exec(text || '');
  if (!m) return { missing: [], added: [], checked: false };
  try {
    const raw = JSON.parse(m[0]) as Partial<{ missing: unknown; added: unknown }>;
    const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map(x => x.trim().slice(0, 300)).slice(0, 40) : []);
    return { missing: list(raw.missing), added: list(raw.added), checked: true };
  } catch {
    return { missing: [], added: [], checked: false };
  }
};

const CHECK_CONFIG = {
  maxOutputTokens: 8192,
  thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
} as const;

// Fact-by-fact comparison of the condensed version against the source.
export const checkCoverage = async (sourceText: string, condensedText: string, modelName: string): Promise<CoverageReport> => {
  const prompt = `
Compare a condensed version of study notes against the original, fact by fact.

<original>
${sourceText}
</original>

<condensed>
${condensedText}
</condensed>

List:
- "missing": every fact (name, number, date, article, example, definition, cause, effect, comparison…) present in the original but absent from the condensed version. A fact counts as present if its meaning survives in shorter words.
- "added": every fact in the condensed version that the original does not contain.
Write each item as a short self-contained fact in the original's language. Ignore wording, order and formatting differences.

Reply with JSON only: {"missing":["…"],"added":["…"]}
`;
  try {
    const ai = createAIClient();
    const res = await ai.models.generateContent({ model: modelName, contents: prompt, config: CHECK_CONFIG });
    return parseCoverage(res.text || '');
  } catch {
    return { missing: [], added: [], checked: false };
  }
};

// Puts missing facts back into the right sections and removes added ones,
// changing nothing else.
export const patchCoverage = async (condensedHtml: string, report: Pick<CoverageReport, 'missing' | 'added'>, modelName: string): Promise<string> => {
  const prompt = `
You fix a condensed one-pager of study notes.

One-pager HTML:
${condensedHtml}

${report.missing.length ? `Facts that were left out — add each one, compactly (a short bullet or a table cell), in the section where it belongs:\n${report.missing.map(f => `- ${f}`).join('\n')}` : ''}

${report.added.length ? `Facts that are not in the student's original notes — remove each one:\n${report.added.map(f => `- ${f}`).join('\n')}` : ''}

Change nothing else: same layout, classes, wording and order. Keep <img data-nm-img> tags and <span data-nm-svg> placeholders.
Output: only the corrected HTML. No commentary, no markdown fences.
`;
  const ai = createAIClient();
  const res = await ai.models.generateContent({ model: modelName, contents: prompt, config: NOTES_GEN_CONFIG });
  return cleanHtmlOutput(res.text || '');
};
