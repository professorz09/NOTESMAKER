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
}

const PLAN_CONFIG = {
  maxOutputTokens: 1024,
  thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
} as const;

// Words that mark a request as a question/search even if the model call
// fails — the safe default, since an answer changes nothing.
const QUESTION_RE = /\?|\b(kya|kahan|kaha|kaun|kab|kyun|kyon|kitna|kitne|batao|bata|dhundo|dhoondo|find|search|where|what|which|who|when|why|how many|is there|hai kya)\b/i;

export const fallbackPlan = (instruction: string): NotesCommandPlan => ({
  mode: QUESTION_RE.test(instruction) ? 'answer' : 'edit',
  scope: 'all',
  sections: [],
  label: '',
});

export const parsePlan = (text: string, headingCount: number, instruction: string): NotesCommandPlan => {
  const m = /\{[\s\S]*\}/.exec(text || '');
  if (!m) return fallbackPlan(instruction);
  try {
    const raw = JSON.parse(m[0]) as Partial<{ mode: string; scope: string; sections: unknown; label: string }>;
    const mode = raw.mode === 'edit' ? 'edit' : raw.mode === 'answer' ? 'answer' : fallbackPlan(instruction).mode;
    const sections = Array.isArray(raw.sections)
      ? Array.from(new Set(raw.sections.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n < headingCount)))
      : [];
    const scope = raw.scope === 'sections' && sections.length ? 'sections' : 'all';
    return { mode, scope, sections: scope === 'sections' ? sections : [], label: typeof raw.label === 'string' ? raw.label.slice(0, 80) : '' };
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

Reply with JSON only: {"mode":"…","scope":"…","sections":[…],"label":"…"}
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
