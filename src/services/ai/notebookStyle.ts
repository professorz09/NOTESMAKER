// "Notebook style" — an opt-in switch that makes study notes come out in a
// clean, print-ready, black-and-white notebook look (arrow + underline
// headings, a left section rule, plain thin-bordered tables) AND tells the AI
// to write them the way that look expects: table-heavy, professional, no
// colour, no unnecessary diagrams, honest PYQ labels.
//
// This module is the single source of truth for the switch. It is plain
// TypeScript (no React, no DOM requirement) because client.ts imports it and
// client.ts also runs inside the Node background worker, where there is no
// localStorage — there the switch simply reads as OFF and nothing changes.

const STORAGE_KEY = 'nm-notebook-style';

const readStored = (): boolean => {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
};

let enabled = readStored();
// Whether the generation currently being set up is study notes (the prompt
// rules only make sense for notes — not UPSC answers, essays or tables).
let notesScope = true;
const listeners = new Set<() => void>();

export const isNotebookStyleOn = (): boolean => enabled;

export const setNotebookStyleOn = (value: boolean): void => {
  enabled = value;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, value ? '1' : '0');
  } catch { /* storage unavailable — keep the in-memory value */ }
  listeners.forEach((l) => l());
};

export const subscribeNotebookStyle = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export const setNotebookPromptScope = (isNotes: boolean): void => {
  notesScope = isNotes;
};

export const notebookPromptActive = (): boolean => enabled && notesScope;

export const NOTEBOOK_PROMPT_RULES = `

**NOTEBOOK STYLE — FOLLOW THESE OVER ANY CONFLICTING FORMATTING RULE ABOVE:**
1. Tables first: put every piece of structured information in a plain HTML <table> — comparisons, provisions, articles, cases, committees, dates/timelines, types/classifications, causes/effects, pros/cons, "basis → details" facts. Use <ul> only for running explanation that is not tabular. A typical section should be mostly tables.
2. Plain markup only: <table><tr><th>…</th></tr><tr><td>…</td></tr></table> with a header row; no inline styles, no colours, no emojis, no icons anywhere.
3. Headings: one <h1> title; main sections as <h2> numbered "1. …", sub-parts as <h3>. Keep headings short.
4. Diagrams: add one ONLY if a simple black-and-white line/box/arrow diagram genuinely explains something a table cannot (a cycle, a process, a cross-section). Never draw maps or landscapes. SVG must be black on white (stroke #000, fill none/white/light grey); otherwise skip the diagram entirely.
5. Write the correct content directly. Never add meta lines such as "correction", "your notes say", "according to NCERT this is wrong" — just state the right fact.
6. Professional, exam-oriented depth: no childish basics or filler, but leave nothing important out. Use <strong> for key terms, numbers, articles and years. Use <div class="note-box"> only for a genuinely critical exam point.
7. Previous-year questions: when you are writing the COMPLETE notes for a topic (not just one section of a larger document), end with an <h2> "UPSC PYQs" section — only questions you are confident are real, each with its exam/year, options, answer and a short explanation. Any question you are not sure of must be labelled "अभ्यास प्रश्न – वर्ष सत्यापित नहीं" (in English notes: "Practice question – year not verified"). If you are writing only one section of a larger document, do NOT add a PYQ section.
`;

// Appends the notebook rules to an HTML-producing notes call. Calls that ask
// for JSON (outlines, restructures) and short calls (titles, small edits) are
// left untouched so their output format can't break.
export const applyNotebookRulesToRequest = <T extends { contents?: any; config?: any }>(params: T): T => {
  if (!notebookPromptActive() || !params) return params;
  const maxTokens = params.config?.maxOutputTokens ?? 0;
  if (maxTokens < 16384) return params;

  const promptText = (() => {
    const c = params.contents;
    if (typeof c === 'string') return c;
    const parts = Array.isArray(c?.parts) ? c.parts : Array.isArray(c) ? c : [];
    return parts.map((p: any) => (typeof p?.text === 'string' ? p.text : '')).join('\n');
  })();
  if (!promptText || /STRICT JSON|JSON ONLY/i.test(promptText)) return params;

  const c = params.contents;
  if (typeof c === 'string') return { ...params, contents: c + NOTEBOOK_PROMPT_RULES };
  if (c && Array.isArray(c.parts)) {
    return { ...params, contents: { ...c, parts: [...c.parts, { text: NOTEBOOK_PROMPT_RULES }] } };
  }
  return params;
};
