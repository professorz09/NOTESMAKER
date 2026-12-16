import React, { useEffect, useMemo, useState, type RefObject } from 'react';
import { Search, Sparkles, X, Globe2, Check, Undo2, AlertTriangle, ShieldCheck } from 'lucide-react';
import { Button } from './Button';
import { toast } from './Toast';
import { sanitizeHtml } from '../utils/sanitize';
import { findInNotes, parseNotes, revealBlock, revealHeading } from '../utils/notesCommandDom';
import type { NotesCommandResult } from '../hooks/useNotesCommand';
import '../liquid-panels.css';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  editorRef: RefObject<HTMLDivElement | null>;
  getCleanHtml: () => string;
  busy: boolean;
  progress: string;
  result: NotesCommandResult | null;
  error: string;
  run: (instruction: string) => Promise<void>;
  apply: () => 'applied' | 'changed' | 'none';
  discard: () => void;
  cancel: () => void;
  model: string;
  setModel: (m: string) => void;
  grounded: boolean;
  setGrounded: (g: boolean) => void;
}

// Ready-made asks for the most common whole-notes jobs; tapping one runs it.
const QUICK_ASKS = ['Compact one-pager banao', 'Notes compact karo', 'Short summary bana do', 'Simple bhasha me likho', 'Points ko tables me badlo'];

export const NotesCommandPanel: React.FC<Props> = ({
  isOpen, onClose, editorRef, getCleanHtml,
  busy, progress, result, error, run, apply, discard, cancel,
  model, setModel, grounded, setGrounded,
}) => {
  const [query, setQuery] = useState('');
  const [notesHtml, setNotesHtml] = useState('');

  // Snapshot the notes when the panel opens; the plain find runs on it.
  useEffect(() => {
    if (isOpen) setNotesHtml(getCleanHtml());
  }, [isOpen, getCleanHtml, result]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, busy, onClose]);

  const notesDoc = useMemo(() => (notesHtml ? parseNotes(notesHtml) : null), [notesHtml]);
  const hits = useMemo(
    () => (notesDoc && query.trim().length >= 2 ? findInNotes(notesDoc, query) : []),
    [notesDoc, query],
  );

  if (!isOpen) return null;

  const hasNotes = !!notesHtml.trim();
  const submit = (ask: string) => {
    if (!ask.trim() || busy) return;
    if (!hasNotes) { toast.info('Pehle kuch notes banao, phir yahan poocho.'); return; }
    setQuery(ask);
    void run(ask);
  };

  const jumpBlock = (i: number) => {
    onClose();
    window.setTimeout(() => { if (editorRef.current) revealBlock(editorRef.current, i); }, 60);
  };
  const jumpHeading = (h: string) => {
    onClose();
    window.setTimeout(() => {
      if (editorRef.current && !revealHeading(editorRef.current, h)) toast.info('Ye section notes me nahi mila.');
    }, 60);
  };

  const onApply = () => {
    const r = apply();
    if (r === 'applied') { toast.success('Notes badal gaye. Undo se pehle wale wapas aa jayenge.'); setQuery(''); onClose(); }
    else if (r === 'changed') toast.warning('Notes beech me badal gaye — naye notes par dobara chalao.');
  };

  const edit = result?.kind === 'edit' ? result : null;
  const answer = result?.kind === 'answer' ? result.answer : null;
  const pct = edit && edit.beforeWords ? Math.round(((edit.afterWords - edit.beforeWords) / edit.beforeWords) * 100) : 0;

  return (
    <div
      className="nm-sheet-wrap nm-backdrop z-[60]"
      onClick={!busy ? onClose : undefined}
      role="dialog"
      aria-modal="true"
      aria-label="AI Search"
    >
      <div className="nm-sheet nm-sheet-b sm:max-w-xl" onClick={e => e.stopPropagation()}>
        <div className="nm-sheet-grab" />
        <div className="px-4 sm:px-5 pt-3 sm:pt-4 pb-3 flex items-center justify-between gap-2">
          <h3 className="nm-head text-base font-bold flex items-center gap-2.5 min-w-0">
            <span className="nm-ico-badge max-[400px]:!hidden"><Search className="w-[18px] h-[18px]" /></span>
            <span className="truncate">AI Search</span>
          </h3>
          <div className="flex items-center gap-1 flex-shrink-0">
            <button
              type="button"
              onClick={() => setGrounded(!grounded)}
              disabled={busy}
              aria-pressed={grounded}
              title={grounded ? 'Live Google search on' : 'Live Google search off'}
              className={`nm-icon-btn !rounded-full ${grounded ? 'on' : ''}`}
            >
              <Globe2 className="w-4 h-4" />
            </button>
            <select
              value={model}
              onChange={e => setModel(e.target.value)}
              className="nm-select min-w-0 max-w-[8.25rem] sm:max-w-[9.5rem]"
              disabled={busy}
              aria-label="AI model"
            >
              <option value="gemini-3.1-flash-lite">Flash Lite (Fast)</option>
              <option value="gemini-3.8-flash">Flash 3.8</option>
              <option value="gemini-3.1-pro-preview">Pro (Deep)</option>
              <option value="gemini-4-argon">Argon 4 (Best)</option>
            </select>
            <button type="button" onClick={onClose} disabled={busy} className="nm-icon-btn !rounded-full" aria-label="Close">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-4 sm:px-5 pb-5 pt-1 overflow-y-auto nm-scroll flex-1 min-h-0" style={{ maxHeight: '80vh' }}>
          <form onSubmit={e => { e.preventDefault(); submit(query); }} className="flex gap-2 mb-3">
            <input
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Dhundo, poocho ya bolo: notes compact karo…"
              className="nm-input min-h-[46px] flex-1 min-w-0"
              autoFocus
              disabled={busy}
              aria-label="Search or tell the AI what to do"
            />
            <Button type="submit" isLoading={busy} disabled={!query.trim()} className="min-h-[46px] !px-4 flex-shrink-0">
              <Sparkles className="w-4 h-4" /> <span className="max-[380px]:hidden">Ask AI</span>
            </Button>
          </form>

          {!busy && !result && !error && !query.trim() && (
            <div className="flex flex-wrap gap-2 mb-4">
              {QUICK_ASKS.map(q => (
                <button key={q} type="button" className="nm-chip min-h-[44px] px-3 text-xs" onClick={() => submit(q)}>
                  {q}
                </button>
              ))}
            </div>
          )}

          {busy && (
            <div className="nm-well rounded-2xl p-3 mb-4 flex items-center gap-3">
              <div className="nm-spinner" />
              <span className="nm-head text-sm font-semibold flex-1 min-w-0">{progress || 'Kaam chal raha hai…'}</span>
              <button type="button" className="nm-btn px-3 min-h-[40px] text-xs" onClick={cancel}>Stop</button>
            </div>
          )}

          {error && !busy && (
            <div className="nm-well rounded-2xl p-3 mb-4 text-sm flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-500 flex-shrink-0 mt-0.5" />
              <span className="nm-head">{error}</span>
            </div>
          )}

          {answer && !busy && (
            <div className="mb-4">
              <div
                className="nm-well nm-answer rounded-2xl p-3 text-sm leading-relaxed"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(answer.answerHtml) }}
              />
              {answer.headings.length > 0 && (
                <div className="flex flex-wrap gap-2 mt-3">
                  {answer.headings.map(h => (
                    <button key={h} type="button" className="nm-chip min-h-[44px] px-3 text-xs max-w-full truncate" onClick={() => jumpHeading(h)}>
                      {h}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {edit && !busy && (
            <div className="mb-2">
              <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                <span className="nm-head text-sm font-semibold truncate min-w-0">{edit.label}</span>
                <span className="nm-badge">
                  {edit.beforeWords} → {edit.afterWords} words{pct ? ` (${pct > 0 ? '+' : ''}${pct}%)` : ''}
                </span>
              </div>
              <p className="nm-muted text-xs mb-2 truncate">{edit.scopeNote}</p>
              {edit.coverage && (
                <p className="nm-muted text-xs mb-2 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 flex-shrink-0" /> {edit.coverage}
                </p>
              )}
              {edit.warning && (
                <p className="text-xs text-amber-600 dark:text-amber-400 mb-2 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" /> {edit.warning}
                </p>
              )}
              <div
                className="editor-content nm-paper nm-scroll rounded-2xl p-4 overflow-y-auto text-[13px]"
                style={{ maxHeight: '45vh', border: '1px solid var(--nm-line)' }}
                dangerouslySetInnerHTML={{ __html: edit.html }}
              />
              <div className="flex gap-2.5 justify-end mt-4">
                <Button type="button" variant="secondary" onClick={discard} className="min-h-[44px]">
                  <Undo2 className="w-4 h-4" /> Discard
                </Button>
                <Button type="button" onClick={onApply} className="min-h-[44px] !px-5">
                  <Check className="w-4 h-4" /> Apply
                </Button>
              </div>
            </div>
          )}

          {!busy && !result && hits.length > 0 && (
            <div>
              <span className="nm-label">Notes me mila ({hits.length}{hits.length >= 40 ? '+' : ''})</span>
              <ul className="mt-1.5 flex flex-col gap-1.5">
                {hits.map(h => (
                  <li key={h.blockIndex}>
                    <button
                      type="button"
                      onClick={() => jumpBlock(h.blockIndex)}
                      className="nm-well w-full text-left rounded-2xl px-3 py-2.5 min-h-[44px]"
                    >
                      {h.heading && <span className="nm-muted block text-[11px] font-semibold truncate">{h.heading}</span>}
                      <span className="nm-head text-sm">{h.snippet}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {!busy && !result && !error && query.trim().length >= 2 && hasNotes && hits.length === 0 && (
            <p className="nm-muted text-xs">Ye shabd notes me nahi hai. Ask AI dabao — AI matlab samajhkar dhundega ya jo bola wo karega.</p>
          )}
        </div>
      </div>
    </div>
  );
};
