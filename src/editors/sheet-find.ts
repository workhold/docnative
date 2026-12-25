import type { SpreadsheetEditorHandle } from '@smartdoca/sheet';
import type { EditorFindSession } from '../model';

// Univer registers the search provider at Steady, after Sheet announces its handle.
// These public lifecycle members are also used by @smartdoca/sheet/interactions.
type FindFacade = NonNullable<ReturnType<SpreadsheetEditorHandle['getRuntime']>>['univerAPI'] & {
  getCurrentLifecycleStage(): number;
  Enum: { LifecycleStages: { Steady: number } };
};

export async function findCells(handle: SpreadsheetEditorHandle, query: string, matchCase: boolean, signal: AbortSignal): Promise<EditorFindSession | null> {
  const api = handle.getRuntime()?.univerAPI as FindFacade | undefined;
  if (!api || signal.aborted) return null;
  const ready = () => api.getCurrentLifecycleStage() >= api.Enum.LifecycleStages.Steady;
  if (!ready()) {
    await new Promise<void>(resolve => {
      const finish = () => {
        subscription.dispose();
        signal.removeEventListener('abort', finish);
        resolve();
      };
      const subscription = api.addEvent('LifeCycleChanged', () => { if (ready()) finish(); });
      signal.addEventListener('abort', finish, { once: true });
    });
    if (signal.aborted || handle.getRuntime()?.univerAPI !== api) return null;
  }
  // A new finder already ignores case. Setting false again waits for a change that never fires.
  const finder = await handle.createTextFinder(query, matchCase ? { matchCase: true } : undefined);
  if (!finder) return null;
  const matches = finder.findAll();
  return {
    total: matches.length,
    step(direction) {
      const range = direction === 1 ? finder.findNext() : finder.findPrevious();
      return range ? matches.findIndex(match => match.sheetId === range.sheetId && match.startRow === range.startRow &&
        match.startColumn === range.startColumn) + 1 : 0;
    },
    replace: value => {
      if (!finder.getCurrentMatch()) finder.findNext();
      return finder.replaceCurrent(value);
    },
    replaceAll: value => finder.replaceAll(value),
    dispose: () => finder.dispose(),
  };
}
