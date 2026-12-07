import { useSyncExternalStore } from 'react';
import { isNotebookStyleOn, setNotebookStyleOn, subscribeNotebookStyle } from '../services/ai/notebookStyle';

// React view of the Notebook-style switch. The switch itself lives in a tiny
// module-level store (services/ai/notebookStyle.ts) so the AI client and the
// exporter can read it without prop-drilling through the whole app.
export const useNotebookStyle = (): [boolean, (value: boolean) => void] => {
  const on = useSyncExternalStore(subscribeNotebookStyle, isNotebookStyleOn, () => false);
  return [on, setNotebookStyleOn];
};
