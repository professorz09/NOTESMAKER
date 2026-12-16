// DOM helpers for the whole-notes AI Search (find + "do anything" commands).
// Everything here works on a detached copy of the document, never the live
// editor, so a command can be previewed and thrown away without touching
// what the student sees.

const HEADING_SEL = 'h1, h2, h3, h4';
// Elements a text match is reported against — the smallest readable block.
const FIND_BLOCK_SEL = 'h1, h2, h3, h4, p, li, td, th, blockquote, figcaption, caption, dt, dd';

export interface NotesHeading {
  index: number;
  level: number;
  text: string;
}

export interface FindHit {
  blockIndex: number;
  heading: string;
  snippet: string;
}

export const parseNotes = (html: string): HTMLDivElement => {
  const div = document.createElement('div');
  div.innerHTML = html;
  return div;
};

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();

export const listHeadings = (root: Element): NotesHeading[] =>
  Array.from(root.querySelectorAll(HEADING_SEL)).map((h, index) => ({
    index,
    level: parseInt(h.tagName[1], 10),
    text: norm(h.textContent || ''),
  }));

// Editor-only chrome (present while editing, stripped from saved notes) is
// skipped, so a hit's index means the same block in the snapshot and in the
// live editor.
const EDITOR_CHROME = '.empty-caption, .table-extend-tfoot, .table-sparkle-bar, .table-extend-bar, .ai-edit-trigger';
const findBlocks = (root: Element): Element[] =>
  Array.from(root.querySelectorAll(FIND_BLOCK_SEL)).filter(el => !el.closest(EDITOR_CHROME));

// A block's own text, without blocks nested in it (a <li> holding a sub-list
// would otherwise report the sub-list's words as its own, twice over).
const ownText = (el: Element): string => {
  if (!el.querySelector(FIND_BLOCK_SEL)) return norm(el.textContent || '');
  const clone = el.cloneNode(true) as Element;
  clone.querySelectorAll(FIND_BLOCK_SEL).forEach(b => b.remove());
  return norm(clone.textContent || '');
};

// Plain (non-AI) text search: case-insensitive, every word of the query must
// appear in the block. Instant and free, so it runs as the student types.
export const findInNotes = (root: Element, query: string, limit = 40): FindHit[] => {
  const words = norm(query).toLowerCase().split(' ').filter(w => w.length > 0);
  if (!words.length) return [];
  const hits: FindHit[] = [];
  let heading = '';
  const headingSet = new Set(Array.from(root.querySelectorAll(HEADING_SEL)));
  findBlocks(root).forEach((el, blockIndex) => {
    if (headingSet.has(el)) heading = norm(el.textContent || '');
    if (hits.length >= limit) return;
    const text = ownText(el);
    const lower = text.toLowerCase();
    if (!words.every(w => lower.includes(w))) return;
    const at = lower.indexOf(words[0]);
    const start = Math.max(0, at - 50);
    const snippet = (start > 0 ? '…' : '') + text.slice(start, start + 160) + (start + 160 < text.length ? '…' : '');
    hits.push({ blockIndex, heading: headingSet.has(el) ? '' : heading, snippet });
  });
  return hits;
};

// Scroll the live editor to a hit and flash it, so a result can be found on
// a long page.
const flash = (el: Element | undefined) => {
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.add('nm-find-hit');
  window.setTimeout(() => el.classList.remove('nm-find-hit'), 2200);
};

export const revealBlock = (editor: Element, blockIndex: number) => flash(findBlocks(editor)[blockIndex]);

export const revealHeading = (editor: Element, text: string) => {
  const want = norm(text).toLowerCase();
  if (!want) return false;
  const heads = Array.from(editor.querySelectorAll(HEADING_SEL));
  const el = heads.find(h => norm(h.textContent || '').toLowerCase() === want)
    || heads.find(h => {
      const t = norm(h.textContent || '').toLowerCase();
      return t.includes(want) || want.includes(t);
    });
  flash(el);
  return !!el;
};

// Pasted images (base64) and SVG diagrams can be most of a note's size. The
// AI never needs their bytes to compact or rewrite text, so they go out as
// small placeholders and are put back exactly as they were afterwards.
export interface MediaStash { imgs: string[]; svgs: string[] }

export const stashMedia = (root: Element): MediaStash => {
  const stash: MediaStash = { imgs: [], svgs: [] };
  root.querySelectorAll('img').forEach(img => {
    const src = img.getAttribute('src') || '';
    if (!src.startsWith('data:')) return;
    img.setAttribute('data-nm-img', String(stash.imgs.length));
    stash.imgs.push(src);
    img.setAttribute('src', '');
  });
  root.querySelectorAll('svg').forEach(svg => {
    if (svg.parentElement?.closest('svg')) return;
    const ph = document.createElement('span');
    ph.setAttribute('data-nm-svg', String(stash.svgs.length));
    ph.textContent = '[diagram]';
    stash.svgs.push(svg.outerHTML);
    svg.replaceWith(ph);
  });
  return stash;
};

export const restoreMedia = (root: Element, stash: MediaStash) => {
  root.querySelectorAll('img[data-nm-img]').forEach(img => {
    const src = stash.imgs[Number(img.getAttribute('data-nm-img'))];
    img.removeAttribute('data-nm-img');
    if (src) img.setAttribute('src', src);
    else img.remove();
  });
  root.querySelectorAll('[data-nm-svg]').forEach(ph => {
    const svg = stash.svgs[Number(ph.getAttribute('data-nm-svg'))];
    if (!svg) { ph.remove(); return; }
    const tmp = document.createElement('div');
    tmp.innerHTML = svg;
    if (tmp.firstElementChild) ph.replaceWith(tmp.firstElementChild);
    else ph.remove();
  });
};

// Top-level blocks grouped so each group starts at an h1/h2 (or a whole
// <section>), the units a long note is split into for a per-part edit.
export const groupTopLevel = (root: Element): string[] => {
  const groups: string[] = [];
  let cur = '';
  Array.from(root.childNodes).forEach(node => {
    const el = node.nodeType === 1 ? (node as Element) : null;
    const startsGroup = !!el && /^(H1|H2|SECTION)$/.test(el.tagName);
    if (startsGroup && cur.trim()) { groups.push(cur); cur = ''; }
    cur += el ? el.outerHTML : (node.textContent || '');
  });
  if (cur.trim()) groups.push(cur);
  return groups;
};

// Pack groups into chunks of at most `max` characters (a single oversized
// group stays whole rather than being cut mid-section).
export const packChunks = (groups: string[], max: number): string[] => {
  const chunks: string[] = [];
  let cur = '';
  for (const g of groups) {
    if (cur && cur.length + g.length > max) { chunks.push(cur); cur = ''; }
    cur += g;
  }
  if (cur) chunks.push(cur);
  return chunks;
};

export const countWords = (html: string): number => {
  const div = document.createElement('div');
  div.innerHTML = html;
  // Text nodes joined with spaces: textContent would glue the last word of
  // one paragraph to the first of the next.
  const parts: string[] = [];
  const walker = document.createTreeWalker(div, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) parts.push(n.textContent || '');
  const t = norm(parts.join(' '));
  return t ? t.split(' ').length : 0;
};

// Plain text with headings marked, for questions about the notes — far
// fewer tokens than the HTML and all a question needs.
export const notesAsText = (root: Element): string => {
  const out: string[] = [];
  const walk = (el: Element) => {
    const tag = el.tagName;
    if (/^H[1-4]$/.test(tag)) { out.push(`\n${'#'.repeat(parseInt(tag[1], 10))} ${norm(el.textContent || '')}`); return; }
    if (tag === 'TR') { out.push(Array.from(el.children).map(c => norm(c.textContent || '')).join(' | ')); return; }
    if (/^(P|LI|BLOCKQUOTE|CAPTION|DT|DD)$/.test(tag)) { out.push((tag === 'LI' ? '- ' : '') + norm(el.textContent || '')); return; }
    Array.from(el.children).forEach(walk);
  };
  Array.from(root.children).forEach(walk);
  return out.filter(Boolean).join('\n');
};

// Replace the sections under the given headings (by heading index) with new
// HTML. Section = the heading and everything after it up to the next heading
// of the same or a higher level.
export const sectionHtmlAt = (root: Element, headingIndex: number): { nodes: Element[]; html: string } | null => {
  const h = root.querySelectorAll(HEADING_SEL)[headingIndex];
  if (!h) return null;
  // A UPSC Q&A heading sits inside its block's header, with the answer in
  // the block itself, so the block is the section.
  const qa = h.closest('.upsc-qa-block');
  if (qa) return { nodes: [qa], html: qa.outerHTML };
  const level = parseInt(h.tagName[1], 10);
  const nodes: Element[] = [h];
  let next = h.nextElementSibling;
  while (next) {
    const m = /^H([1-4])$/.exec(next.tagName);
    if (m && parseInt(m[1], 10) <= level) break;
    nodes.push(next);
    next = next.nextElementSibling;
  }
  return { nodes, html: nodes.map(n => n.outerHTML).join('\n') };
};

export const replaceNodes = (nodes: Element[], html: string) => {
  const first = nodes[0];
  const parent = first?.parentNode;
  if (!parent) return;
  const tmp = document.createElement('div');
  tmp.innerHTML = html;
  Array.from(tmp.childNodes).forEach(n => parent.insertBefore(n, first));
  nodes.forEach(n => n.remove());
};
