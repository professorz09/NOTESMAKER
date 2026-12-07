// Stylesheet + helpers for the "Notebook style" look. One CSS generator is
// used for both the live editor (scope `.editor-content.nb-style`) and the
// PDF / image export (scope `.pdf-export-content`), so the exported pages
// look exactly like the screen.
//
// The left section rule: every block that follows an <h2> gets a 2px left
// border. On screen that is done with the sibling selector (`h2 ~ …`); in the
// export each page only holds that page's blocks, so the exporter marks the
// blocks of a section with `.nb-in` instead (see markNotebookSections) and the
// same rules apply. Tables can't take a padded left border, so they draw the
// rule with two box-shadows (a white one covering a black one, leaving a 2px
// strip at exactly the same x as the other blocks' border).

export const buildNotebookCss = (scope: string): string => {
  const S = scope;
  const inSection = (sel: string) => `${S} h2 ~ ${sel}, ${S} ${sel}.nb-in`;
  // Boxed blocks (tables, callouts) draw the section rule with box-shadows
  // instead of a border, since their own border is the box.
  const BOXED = ['table', '.note-box', '.key-point', '.answer-variant'];
  const notBoxed = BOXED.map((b) => `:not(${b})`).join('');
  return `
    ${S} { background: #ffffff !important; color: #000000 !important; }
    ${S} h1 {
      color: #000 !important; font-size: 1.6em; font-weight: 800; display: table;
      border-bottom: 2.5px solid #000 !important; padding: 0 40px 4px 0; margin: 4px 0 14px;
    }
    ${S} h2 {
      color: #000 !important; font-size: 1.25em; font-weight: 800; display: inline-block;
      background: none !important; border: none !important; border-bottom: 2px solid #000 !important;
      padding: 0 30px 3px 0 !important; margin: 18px 0 0 0 !important;
    }
    ${S} h2::before { content: "\\2192\\00a0"; }
    ${S} h3 {
      color: #000 !important; font-size: 1.05em; font-weight: 700; display: table;
      border: none !important; padding: 12px 24px 3px 0; margin: 0;
      background: linear-gradient(#000, #000) no-repeat left bottom / 100% 1.5px;
    }
    ${S} h3::before { content: "\\2192\\00a0"; }
    ${S} h4 { color: #000 !important; font-weight: 700; }
    ${S} strong { color: #000 !important; }
    ${S} a { color: #000 !important; }
    ${S} table { border-collapse: collapse; width: 100%; border: 1px solid #555 !important; }
    ${S} th {
      background: #efefef !important; color: #000 !important; border: 1px solid #555 !important;
      font-weight: 700; text-align: left; padding: 6px 8px; font-size: 0.95em;
    }
    ${S} td { background: #ffffff !important; color: #000 !important; border: 1px solid #555 !important; padding: 6px 8px; vertical-align: top; }
    ${S} tr:nth-child(even) td, ${S} tr:hover td { background: #ffffff !important; }
    ${S} .note-box, ${S} .key-point, ${S} .answer-variant {
      background: #ffffff !important; color: #000 !important;
      border: 1.3px solid #000 !important; border-radius: 0 !important;
    }

    /* Left section rule */
    ${inSection(`:not(h2):not(h1)${notBoxed}`)} {
      margin-left: 8px !important; margin-top: 0 !important; margin-bottom: 0 !important;
      border-left: 2px solid #000 !important; padding-left: 22px !important;
      padding-top: 2px; padding-bottom: 10px;
    }
    ${inSection('ul')}, ${inSection('ol')} { padding-left: 42px !important; }
    ${inSection('h3')} {
      display: block; width: fit-content; padding-top: 12px; padding-bottom: 3px;
      background: linear-gradient(#000, #000) no-repeat 22px bottom / calc(100% - 22px) 1.5px;
    }
    ${BOXED.map((b) => inSection(b)).join(', ')} {
      margin: 8px 0 8px 32px !important; width: calc(100% - 32px) !important; box-sizing: border-box;
      box-shadow: -14px 0 0 8px #ffffff, -16px 0 0 8px #000000;
    }
  `;
};

const LIVE_STYLE_ID = 'nm-notebook-live-style';

// Injects the live-editor copy of the notebook stylesheet once.
export const ensureNotebookLiveStyles = (): void => {
  if (typeof document === 'undefined' || document.getElementById(LIVE_STYLE_ID)) return;
  const tag = document.createElement('style');
  tag.id = LIVE_STYLE_ID;
  tag.textContent = buildNotebookCss('.editor-content.nb-style');
  document.head.appendChild(tag);
};

// Marks the flattened flow blocks of the export that belong to a section
// (everything after an <h2> up to the next <h2>/<h1>) so the left rule
// survives page breaks.
export const markNotebookSections = (blocks: HTMLElement[]): void => {
  let inSection = false;
  for (const el of blocks) {
    if (el.tagName === 'H2') { inSection = true; continue; }
    if (el.tagName === 'H1') { inSection = false; continue; }
    if (inSection) el.classList.add('nb-in');
  }
};
