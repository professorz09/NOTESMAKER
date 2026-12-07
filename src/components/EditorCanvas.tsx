import React from 'react';
import { GenerationStatus } from '../types';
import { EmptyState } from './EmptyState';
import { NoteSkeleton } from './NoteSkeleton';
import { NextQuestionPanel } from './NextQuestionPanel';
import { PYQQuestionPicker } from './PYQQuestionPicker';
import { BatchQueuePanel } from './BatchQueuePanel';
import '../liquid-top.css';
import type { UPSCAnswerStyle, UPSCSubject, PYQQuestionItem } from '../services/ai/index';
import type { BatchQueueItem } from '../hooks/useBatchQueue';
import { useNotebookStyle } from '../hooks/useNotebookStyle';
import { ensureNotebookLiveStyles } from '../utils/notebookCss';

interface EditorCanvasProps {
  generatedHtml: string | null;
  status: GenerationStatus;
  isEditing: boolean;
  fontSize: number;
  lineHeight: number;
  editorRef: React.RefObject<HTMLDivElement | null>;
  handleEditorInput: (e: React.FormEvent<HTMLDivElement>) => void;
  handleEditorBlur: () => void;
  handleEditorKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => void;
  handleEditorPaste: (e: React.ClipboardEvent<HTMLDivElement>) => void;
  mode: 'topic' | 'text' | 'file' | 'transcript' | 'currentAffairs';
  onGetStarted?: () => void;
  // UPSC next question flow
  outputStyle: 'notes' | 'upsc' | 'essay' | 'research' | 'table';
  upscAnswerStyle: UPSCAnswerStyle;
  upscSubject: UPSCSubject;
  marks: number;
  handleNextUPSCQuestion: (style?: UPSCAnswerStyle, marks?: number, customQuestion?: string, subject?: UPSCSubject) => void;
  // PYQ question-bank pipeline
  pyqQuestions: PYQQuestionItem[] | null;
  pyqSelectedIds: Set<string>;
  togglePyqQuestion: (id: string) => void;
  setAllPyqSelected: (selected: boolean) => void;
  onDismissPyqQuestions: () => void;
  onGeneratePyqAnswers: () => void;
  // Batch Question Queue
  batchQueueItems: BatchQueueItem[];
  onAddToBatchQueue: (rawText: string, overrides?: {
    outputStyle?: 'notes' | 'upsc' | 'essay' | 'research';
    answerStyle?: UPSCAnswerStyle;
    marks?: number;
    subject?: UPSCSubject;
    multiVariant?: boolean;
  }) => void;
  onRemoveFromBatchQueue: (id: string) => void;
  onRetryBatchItem: (id: string) => void;
  batchTabRunning: boolean;
  onContinueBatchQueue: () => void;
  onStopBatchQueue: () => void;
  onResumeBatchQueue: () => void;
  batchWorkerActive: boolean;
  // A saved note is being fetched — show the skeleton rather than whatever
  // was on the canvas a moment ago.
  isOpeningProject: boolean;
}

export const EditorCanvas: React.FC<EditorCanvasProps> = ({
  generatedHtml,
  status,
  isEditing,
  fontSize,
  lineHeight,
  editorRef,
  handleEditorInput,
  handleEditorBlur,
  handleEditorKeyDown,
  handleEditorPaste,
  mode,
  onGetStarted,
  outputStyle,
  upscAnswerStyle,
  upscSubject,
  marks,
  handleNextUPSCQuestion,
  pyqQuestions,
  pyqSelectedIds,
  togglePyqQuestion,
  setAllPyqSelected,
  onDismissPyqQuestions,
  onGeneratePyqAnswers,
  batchQueueItems,
  onAddToBatchQueue,
  onRemoveFromBatchQueue,
  onRetryBatchItem,
  batchTabRunning,
  onContinueBatchQueue,
  onStopBatchQueue,
  onResumeBatchQueue,
  batchWorkerActive,
  isOpeningProject,
}) => {
  const showContent = !!generatedHtml;
  const isBusy = status !== GenerationStatus.IDLE;
  const [notebookStyle] = useNotebookStyle();
  React.useEffect(() => { if (notebookStyle) ensureNotebookLiveStyles(); }, [notebookStyle]);

  return (
    <div className="w-full max-w-[900px] mx-auto">
      <div
        className={`editor-container page-container size-a4 editor-content nm-paper relative bg-white dark:bg-[#141417] ${isEditing ? 'is-editing' : ''} ${notebookStyle ? 'nb-style' : ''}`}
        style={{ fontSize: `${fontSize}pt`, '--editor-lh': lineHeight } as React.CSSProperties}
      >
        {/* Overlaid, NOT swapped in place of the editor. Unmounting the
            contentEditable would null out editorRef, and the effect that
            paints saved content into it only re-runs when the HTML itself
            changes — so reopening a note whose content matched what was
            already loaded would have remounted an empty editor and left the
            page blank. Covering it sidesteps that entirely. */}
        {isOpeningProject && (
          <div className="absolute inset-0 z-10 bg-white dark:bg-[#141417] rounded-[inherit] p-[12mm] overflow-hidden">
            <NoteSkeleton />
          </div>
        )}
        {!showContent ? (
          <EmptyState onGetStarted={onGetStarted} />
        ) : (
          <div
            className={`min-h-[267mm] outline-none ${isEditing ? 'cursor-text' : ''}`}
            contentEditable={isEditing}
            suppressContentEditableWarning
            ref={editorRef}
            onInput={handleEditorInput}
            onBlur={handleEditorBlur}
            onKeyDown={handleEditorKeyDown}
            onPaste={handleEditorPaste}
          />
        )}
      </div>

      {/* PYQ question-bank picker — shown once "Find PYQ Question Set" (in
          the sidebar) has returned candidates. Stays mounted through
          generation so ticked questions' answers visibly append below one
          by one instead of the panel disappearing mid-run. */}
      {mode !== 'transcript' && outputStyle === 'upsc' && pyqQuestions && pyqQuestions.length > 0 && (
        <PYQQuestionPicker
          questions={pyqQuestions}
          selectedIds={pyqSelectedIds}
          onToggle={togglePyqQuestion}
          onSetAllSelected={setAllPyqSelected}
          onDismiss={onDismissPyqQuestions}
          onGenerate={onGeneratePyqAnswers}
          isGenerating={isBusy}
        />
      )}

      {/* Create Next UPSC Question panel — stays mounted during generation so
          the answer appends below without the panel vanishing / the screen
          blocking; it just shows a clean "generating" state on its button. */}
      {mode !== 'transcript' && outputStyle === 'upsc' && generatedHtml && !pyqQuestions && (
        <NextQuestionPanel
          defaultStyle={upscAnswerStyle}
          defaultMarks={marks}
          defaultSubject={upscSubject}
          isGenerating={isBusy}
          onGenerate={(style, wl, q, subj) => handleNextUPSCQuestion(style, wl, q, subj)}
          onAddToQueue={(style, wl, q, subj) => onAddToBatchQueue(q, {
            outputStyle: 'upsc', answerStyle: style, marks: wl, subject: subj,
          })}
          queuedCount={batchQueueItems.filter(it => it.outputStyle === 'upsc').length}
        />
      )}

      {/* Batch Question Queue — add any number of topics/questions across
          Notes/UPSC/Essay/Research and they generate one at a time in the
          background. Independent of the panels above: works whether or not
          a document exists yet, and stays usable during generation. */}
      {mode === 'topic' && outputStyle !== 'table' && (
        <BatchQueuePanel
          items={batchQueueItems}
          outputStyle={outputStyle}
          onAdd={onAddToBatchQueue}
          onRemove={onRemoveFromBatchQueue}
          onRetry={onRetryBatchItem}
          isTabRunning={batchTabRunning}
          onContinue={onContinueBatchQueue}
          onStop={onStopBatchQueue}
          onResume={onResumeBatchQueue}
          workerActive={batchWorkerActive}
        />
      )}

      <div className="h-12 flex items-center justify-center mt-4 opacity-0 hover:opacity-100 transition-opacity">
        <span className="nm-label">End of Document</span>
      </div>
    </div>
  );
};
