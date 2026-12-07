import React from 'react';
import { NotebookPen } from 'lucide-react';
import { useNotebookStyle } from '../../hooks/useNotebookStyle';

// "Notebook Style" switch — clean black-and-white notebook look (arrow +
// underline headings, left section rule, plain tables) on screen, in the PDF
// and in the page-image export; and table-heavy, professional writing rules
// for the AI while it's on. Reuses the sidebar's shared toggle styling.
export const SidebarNotebookToggle: React.FC = () => {
  const [on, setOn] = useNotebookStyle();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => setOn(!on)}
      title="Black & white notebook look with tables — on screen, in PDF and in page images. Also tells the AI to write table-heavy, exam-ready notes."
      className={`nms-toggle ${on ? 'on' : ''}`}
    >
      <NotebookPen className={`w-[18px] h-[18px] flex-shrink-0 ${on ? 'nm-accent-text' : 'nm-muted'}`} />
      <span className="flex-1 min-w-0">
        <span className="block nm-head text-[13px] font-bold leading-tight">Notebook Style</span>
        <span className="nm-muted text-[11px] leading-snug mt-0.5 line-clamp-2">B&amp;W notebook look, table-heavy notes, verified-PYQ labels — PDF &amp; page images too</span>
      </span>
      <span className={`nm-switch ${on ? 'on' : ''}`} aria-hidden="true" />
    </button>
  );
};
