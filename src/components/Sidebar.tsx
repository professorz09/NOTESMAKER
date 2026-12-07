import React from 'react';
import { GenerationStatus } from '../types';
import '../liquid-sidebar.css';
import { ProjectsPanel } from './ProjectsPanel';
import type { ProjectMeta } from '../hooks/useProjects';
import type { UPSCAnswerStyle, UPSCSubject, DetailLevel } from '../services/ai/index';
import {
  SidebarHeader,
  SidebarModeTabs,
  SidebarInputSection,
  SidebarCurrentAffairs,
  SidebarOutputStyleSelector,
  SidebarUPSCSettings,
  SidebarLanguageModel,
  SidebarDetailLevel,
  SidebarGroundingToggle,
  SidebarNotebookToggle,
  SidebarPdfTools,
  SidebarExtraTools,
  SidebarOnePager,
  SidebarFooter,
} from './sidebar/index';

interface SidebarProps {
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  mode: 'topic' | 'text' | 'file' | 'transcript' | 'currentAffairs';
  setMode: (mode: 'topic' | 'text' | 'file' | 'transcript' | 'currentAffairs') => void;
  outputStyle: 'notes' | 'upsc' | 'essay' | 'research' | 'table';
  setOutputStyle: (style: 'notes' | 'upsc' | 'essay' | 'research' | 'table') => void;
  upscAnswerStyle: UPSCAnswerStyle;
  setUpscAnswerStyle: (s: UPSCAnswerStyle) => void;
  upscSubject: UPSCSubject;
  setUpscSubject: (s: UPSCSubject) => void;
  tableInstruction: string;
  setTableInstruction: (v: string) => void;
  upscMarks: number;
  setUpscMarks: (marks: number) => void;
  detailLevel: DetailLevel;
  setDetailLevel: (level: DetailLevel) => void;
  groundingEnabled: boolean;
  setGroundingEnabled: (v: boolean) => void;
  upscGroundingEnabled: boolean;
  setUpscGroundingEnabled: (v: boolean) => void;
  upscMultiVariant: boolean;
  setUpscMultiVariant: (v: boolean) => void;
  onFindPYQQuestions: () => void;
  isFindingPyq: boolean;
  notesProgress: { current: number; total: number; label: string } | null;
  topicInput: string;
  setTopicInput: (input: string) => void;
  textInput: string;
  setTextInput: (input: string) => void;
  files: { name: string; mimeType: string; data: string }[];
  handleFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  removeFile: (index: number) => void;
  language: string;
  setLanguage: (lang: string) => void;
  aiModel: string;
  setAiModel: (model: string) => void;
  handleGenerate: (e: React.FormEvent) => void;
  handleGenerateTable: (e: React.MouseEvent) => void;
  status: GenerationStatus;
  handleClearCanvas: () => void;
  handleUndo: () => void;
  canUndo: boolean;
  projects: ProjectMeta[];
  projectsLoading: boolean;
  projectsError: string | null;
  activeProjectId: string | null;
  isSupabaseConfigured: boolean;
  lastSavedAt: Date | null;
  onFetchProjects: () => void;
  onSync: () => void;
  onSaveNow: () => void;
  onSelectProject: (id: string) => void;
  openingProjectId: string | null;
  onCreateProject: () => void;
  onDeleteProject: (id: string) => void;
  onRenameProject: (id: string, name: string) => void;
  hasContent: boolean;
  translatePdfFile: { name: string; mimeType: string; data: string } | null;
  handleTranslatePdfUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handleTranslatePdf: () => void;
  handleResumePdf: () => void;
  setTranslatePdfFile: (f: null) => void;
  translateProgress: { current: number; total: number; secondsLeft?: number } | null;
  translateResumeState: { pdfName: string; startPage: number; total: number } | null;
  setTranslateResumeState: (s: null) => void;
  answerPdfFile: { name: string; mimeType: string; data: string } | null;
  setAnswerPdfFile: (f: null) => void;
  handleAnswerPdfUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handleAnalyzeAnswer: () => void;
  answerAnalyzing: boolean;
  topperCopyFile: { name: string; mimeType: string; data: string } | null;
  setTopperCopyFile: (f: null) => void;
  handleTopperCopyUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handleGenerateFromTopperCopy: () => void;
  topperGenerating: boolean;
  onePagerTopicInput: string;
  setOnePagerTopicInput: (v: string) => void;
  onePagerTopics: string[];
  onePagerLoading: boolean;
  handleAddOnePager: () => void;
  transcriptInput: string;
  setTranscriptInput: (v: string) => void;
  handleTranscriptFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  handleGenerateTranscript: () => void;
  handleRestructureDraft: () => void;
  isRestructuringDraft: boolean;
  draftBackup: string | null;
  handleUndoRestructureDraft: () => void;
  transcriptProgress: { current: number; total: number; step: 'fetch' | 'restructure' | 'structure' | 'detail'; note?: string } | null;
  youtubeUrl: string;
  setYoutubeUrl: (v: string) => void;
  caUrls: string;
  setCaUrls: (v: string) => void;
  caDate: string;
  setCaDate: (v: string) => void;
  caStyle: 'quick' | 'deep' | 'scan' | 'agentic';
  setCaStyle: (v: 'quick' | 'deep' | 'scan' | 'agentic') => void;
  caDepth: 'deep' | 'standard';
  setCaDepth: (v: 'deep' | 'standard') => void;
  caProgress: { current: number; total: number; note: string } | null;
  handleGenerateCurrentAffairs: () => void;
  onReadDateRange: (start: string, end: string) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  sidebarOpen, setSidebarOpen,
  mode, setMode,
  outputStyle, setOutputStyle,
  upscAnswerStyle, setUpscAnswerStyle,
  upscSubject, setUpscSubject,
  tableInstruction, setTableInstruction,
  upscMarks, setUpscMarks,
  detailLevel, setDetailLevel,
  groundingEnabled, setGroundingEnabled,
  upscGroundingEnabled, setUpscGroundingEnabled,
  upscMultiVariant, setUpscMultiVariant,
  onFindPYQQuestions, isFindingPyq,
  notesProgress,
  topicInput, setTopicInput,
  textInput, setTextInput,
  files, handleFileUpload, removeFile,
  language, setLanguage,
  aiModel, setAiModel,
  handleGenerate, handleGenerateTable,
  status, handleClearCanvas, handleUndo, canUndo,
  projects, projectsLoading, projectsError, activeProjectId, isSupabaseConfigured,
  lastSavedAt, onFetchProjects, onSync, onSaveNow, onSelectProject, openingProjectId, onCreateProject, onDeleteProject,
  onRenameProject, hasContent,
  translatePdfFile, handleTranslatePdfUpload, handleTranslatePdf, handleResumePdf,
  setTranslatePdfFile, translateProgress, translateResumeState, setTranslateResumeState,
  answerPdfFile, setAnswerPdfFile, handleAnswerPdfUpload, handleAnalyzeAnswer, answerAnalyzing,
  topperCopyFile, setTopperCopyFile, handleTopperCopyUpload, handleGenerateFromTopperCopy, topperGenerating,
  onePagerTopicInput, setOnePagerTopicInput, onePagerTopics, onePagerLoading, handleAddOnePager,
  transcriptInput, setTranscriptInput, handleTranscriptFileUpload, handleGenerateTranscript, transcriptProgress,
  handleRestructureDraft, isRestructuringDraft, draftBackup, handleUndoRestructureDraft,
  youtubeUrl, setYoutubeUrl,
  caUrls, setCaUrls, caDate, setCaDate, caStyle, setCaStyle, caDepth, setCaDepth, caProgress, handleGenerateCurrentAffairs,
  onReadDateRange,
}) => {
  const isGenerating = status !== GenerationStatus.IDLE;

  const handleMainClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (mode === 'currentAffairs') { e.preventDefault(); handleGenerateCurrentAffairs(); return; }
    if (mode === 'transcript') { e.preventDefault(); handleGenerateTranscript(); return; }
    if (outputStyle === 'table') { handleGenerateTable(e); return; }
    e.preventDefault();
    handleGenerate(e as unknown as React.FormEvent);
  };

  // Enter inside a sidebar field: same as pressing Generate (each mode has
  // its own pipeline), and nothing at all while a run is going.
  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isGenerating) return;
    handleMainClick(e as unknown as React.MouseEvent<HTMLButtonElement>);
  };

  return (
    <>
      {sidebarOpen && (
        <div
          className="fixed inset-0 nm-backdrop z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        // When closed on mobile, -translate-x-[105%] pushes the panel
        // entirely off-screen (plus a tiny gap) so the right-edge border
        // doesn't slip back into the viewport as a 1px vertical strip.
        // The desktop right border only exists in the open state (.nms-open) for
        // belt-and-suspenders.
        // Width is applied CONDITIONALLY per state — never emit two
        // competing `lg:w-*` utilities at once. Previously the base class
        // always carried `lg:w-[360px]` while the closed state added
        // `lg:w-0`; Tailwind kept the 360px rule, so on desktop the panel
        // refused to collapse. Now the open branch owns the desktop width
        // and the closed branch owns the zero-width collapse.
        className={`
          nms-aside fixed lg:relative z-50
          w-[88vw] max-w-[340px] sm:max-w-[360px]
          flex flex-col
          transition-all duration-300 ease-in-out overflow-hidden
          ${sidebarOpen
            ? 'nms-open translate-x-0 lg:w-[360px] xl:w-[380px]'
            : '-translate-x-[105%] lg:translate-x-0 lg:w-0 lg:max-w-0'}
        `}
        style={{
          height: '100dvh',
          paddingTop: 'env(safe-area-inset-top, 0px)',
        }}
        aria-hidden={!sidebarOpen && typeof window !== 'undefined' && window.innerWidth < 1024}
      >
        <SidebarHeader />

        <div className="flex-1 min-h-0 overflow-y-auto nms-scroll px-4 pt-3 pb-5 space-y-5">
          <SidebarModeTabs mode={mode} setMode={setMode} />

          {mode === 'currentAffairs' ? (
            <SidebarCurrentAffairs
              caUrls={caUrls}
              setCaUrls={setCaUrls}
              caDate={caDate}
              setCaDate={setCaDate}
              caStyle={caStyle}
              setCaStyle={setCaStyle}
              caDepth={caDepth}
              setCaDepth={setCaDepth}
              caProgress={caProgress}
            />
          ) : (
            <SidebarInputSection
              mode={mode}
              outputStyle={outputStyle}
              topicInput={topicInput}
              setTopicInput={setTopicInput}
              textInput={textInput}
              setTextInput={setTextInput}
              tableInstruction={tableInstruction}
              setTableInstruction={setTableInstruction}
              files={files}
              handleFileUpload={handleFileUpload}
              removeFile={removeFile}
              handleGenerate={handleFormSubmit}
              transcriptInput={transcriptInput}
              setTranscriptInput={setTranscriptInput}
              handleTranscriptFileUpload={handleTranscriptFileUpload}
              transcriptProgress={transcriptProgress}
              handleRestructureDraft={handleRestructureDraft}
              isRestructuringDraft={isRestructuringDraft}
              draftBackup={draftBackup}
              handleUndoRestructureDraft={handleUndoRestructureDraft}
              isGenerating={isGenerating}
              youtubeUrl={youtubeUrl}
              setYoutubeUrl={setYoutubeUrl}
            />
          )}

          {notesProgress && (
            <div className="space-y-1.5 nms-card px-3 py-2.5">
              <div className="nms-bar">
                <div
                  style={{
                    width: `${Math.max(6, Math.round((notesProgress.current / Math.max(1, notesProgress.total)) * 100))}%`,
                  }}
                />
              </div>
              <p className="text-[11px] nm-muted leading-snug truncate">{notesProgress.label}</p>
            </div>
          )}

          {mode !== 'transcript' && mode !== 'currentAffairs' && (
            <SidebarOutputStyleSelector outputStyle={outputStyle} setOutputStyle={setOutputStyle} />
          )}

          {mode !== 'transcript' && mode !== 'currentAffairs' && outputStyle === 'upsc' && (
            <SidebarUPSCSettings
              upscMarks={upscMarks}
              setUpscMarks={setUpscMarks}
              upscAnswerStyle={upscAnswerStyle}
              setUpscAnswerStyle={setUpscAnswerStyle}
              upscSubject={upscSubject}
              setUpscSubject={setUpscSubject}
              onFindPYQQuestions={onFindPYQQuestions}
              isFindingPyq={isFindingPyq}
            />
          )}

          {mode !== 'currentAffairs' && (mode === 'transcript' || outputStyle === 'notes') && (
            <SidebarDetailLevel
              detailLevel={detailLevel} setDetailLevel={setDetailLevel} mode={mode}
              groundingEnabled={groundingEnabled} setGroundingEnabled={setGroundingEnabled}
            />
          )}

          {mode !== 'currentAffairs' && (mode === 'transcript' || outputStyle === 'notes') && (
            <SidebarNotebookToggle />
          )}

          {mode === 'topic' && (outputStyle === 'upsc' || outputStyle === 'essay') && (
            <SidebarGroundingToggle
              groundingEnabled={upscGroundingEnabled}
              setGroundingEnabled={setUpscGroundingEnabled}
              label="Google Grounding"
              description="Verifies quotes, dates, article numbers and figures via live search before writing — real facts instead of plausible-sounding guesses. On by default; turn off for a faster answer without live search."
            />
          )}

          {mode === 'topic' && outputStyle === 'upsc' && (
            <SidebarGroundingToggle
              groundingEnabled={upscMultiVariant}
              setGroundingEnabled={setUpscMultiVariant}
              label="Multiple Intro/Outro Options"
              description="Writes 2 alternate openings and 2 alternate closings for the same body, so you can pick whichever fits your own exam-writing style. Off by default — one fixed intro/outro."
            />
          )}

          <SidebarLanguageModel
            language={language}
            setLanguage={setLanguage}
            aiModel={aiModel}
            setAiModel={setAiModel}
          />

          <SidebarExtraTools>
          <SidebarPdfTools
            isGenerating={isGenerating}
            translatePdfFile={translatePdfFile}
            handleTranslatePdfUpload={handleTranslatePdfUpload}
            handleTranslatePdf={handleTranslatePdf}
            handleResumePdf={handleResumePdf}
            setTranslatePdfFile={setTranslatePdfFile}
            translateProgress={translateProgress}
            translateResumeState={translateResumeState}
            setTranslateResumeState={setTranslateResumeState}
            answerPdfFile={answerPdfFile}
            setAnswerPdfFile={setAnswerPdfFile}
            handleAnswerPdfUpload={handleAnswerPdfUpload}
            handleAnalyzeAnswer={handleAnalyzeAnswer}
            answerAnalyzing={answerAnalyzing}
            topperCopyFile={topperCopyFile}
            setTopperCopyFile={setTopperCopyFile}
            handleTopperCopyUpload={handleTopperCopyUpload}
            handleGenerateFromTopperCopy={handleGenerateFromTopperCopy}
            topperGenerating={topperGenerating}
          />

          <SidebarOnePager
            onePagerTopicInput={onePagerTopicInput}
            setOnePagerTopicInput={setOnePagerTopicInput}
            onePagerTopics={onePagerTopics}
            onePagerLoading={onePagerLoading}
            handleAddOnePager={handleAddOnePager}
          />
          </SidebarExtraTools>

          <ProjectsPanel
            projects={projects}
            loading={projectsLoading}
            error={projectsError}
            activeProjectId={activeProjectId}
            isSupabaseConfigured={isSupabaseConfigured}
            lastSavedAt={lastSavedAt}
            onOpen={onFetchProjects}
            onSync={onSync}
            onSaveNow={onSaveNow}
            onSelectProject={onSelectProject}
            openingProjectId={openingProjectId}
            onCreateProject={onCreateProject}
            onDeleteProject={onDeleteProject}
            onRenameProject={onRenameProject}
            hasContent={hasContent}
            onReadDateRange={onReadDateRange}
          />
        </div>

        <SidebarFooter
          outputStyle={outputStyle}
          mode={mode}
          isGenerating={isGenerating || isRestructuringDraft}
          canUndo={canUndo}
          handleMainClick={handleMainClick}
          handleClearCanvas={handleClearCanvas}
          handleUndo={handleUndo}
        />
      </aside>
    </>
  );
};
