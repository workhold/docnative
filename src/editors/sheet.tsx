import { t, useLocale } from '../i18n';
import { MessageSquare } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { SpreadsheetEditor, type ResourceAdapter, type SpreadsheetCellRange, type SpreadsheetEditorHandle, type SpreadsheetMenuExtension, type WorkbookSnapshot } from '@smartdoca/sheet';
import { createExlsxBaseline, createExlsxCollaborationSession, restoreExlsxDocument, type ExlsxCollaborationSession } from '@smartdoca/sheet/yjs';
import '@smartdoca/sheet/style.css';
import { taskRows } from '../samples';
import { isLocalAsset } from '../assets';
import { db, initializeContent } from '../db';
import type { AnnotationTarget, DocumentNode, EditorFindSession, SearchPart } from '../model';
import { anchorsOf, type RuntimeProps } from './types';

function columnName(index: number) {
  let result = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) result = String.fromCharCode(65 + (n - 1) % 26) + result;
  return result;
}

function cellAddress(range: SpreadsheetCellRange) {
  const start = columnName(range.startColumn) + (range.startRow + 1);
  const end = columnName(range.endColumn) + (range.endRow + 1);
  return start === end ? start : start + ':' + end;
}

function captureCellNote(handle: SpreadsheetEditorHandle | null, value = handle?.captureCommentAnchor()): AnnotationTarget | null {
  const range = value && handle?.resolveCommentAnchor(value);
  if (!value || !range || !handle) return null;
  const sheet = handle.getSnapshot().sheets[range.sheetId];
  const text = sheet?.cellData?.[range.startRow]?.[range.startColumn]?.v;
  const place = (sheet?.name ?? t('editor.sheet')) + ' · ' + cellAddress(range);
  return { anchor: { kind: 'sheet', value }, quote: text === undefined || text === null ? place : `${place} · ${text}` };
}

async function revealCellNote(handle: SpreadsheetEditorHandle, anchor: Parameters<SpreadsheetEditorHandle['revealCommentAnchor']>[0]) {
  const range = handle.revealCommentAnchor(anchor);
  if (!range) return false;
  const api = handle.getRuntime()?.univerAPI;
  const sheet = api?.getActiveWorkbook()?.getWorkbook?.()?.getSheetBySheetId(range.sheetId);
  if (!api || !sheet) return true;
  const freeze = sheet.getConfig().freeze;
  const scroll: { sheetViewStartRow?: number; sheetViewStartColumn?: number; offsetY?: number; offsetX?: number } = {};
  if (freeze.ySplit > 0 && range.startRow >= freeze.startRow) {
    scroll.sheetViewStartRow = range.startRow;
    let height = 0;
    for (let row = freeze.startRow - freeze.ySplit; row < freeze.startRow; row++) {
      if (sheet.getRowVisible(row)) height += sheet.getRowHeight(row);
    }
    scroll.offsetY = -height;
  }
  if (freeze.xSplit > 0 && range.startColumn >= freeze.startColumn) {
    scroll.sheetViewStartColumn = range.startColumn;
    let width = 0;
    for (let column = freeze.startColumn - freeze.xSplit; column < freeze.startColumn; column++) {
      if (sheet.getColVisible(column)) width += sheet.getColumnWidth(column);
    }
    scroll.offsetX = -width;
  }
  if (Object.keys(scroll).length) await api.executeCommand('sheet.command.scroll-view', scroll);
  return true;
}

async function findCells(handle: SpreadsheetEditorHandle, query: string, matchCase: boolean): Promise<EditorFindSession | null> {
  const finder = await handle.createTextFinder(query, { matchCase });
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

export function sheetParts(snapshot: WorkbookSnapshot, handle?: SpreadsheetEditorHandle): SearchPart[] {
  const parts: SearchPart[] = [];
  for (const [sheetId, sheet] of Object.entries(snapshot.sheets)) {
    for (const [row, cells] of Object.entries(sheet.cellData ?? {})) {
      if (!cells) continue;
      for (const [column, cell] of Object.entries(cells)) {
        if (!cell || typeof cell !== 'object') continue;
        const value = cell as { v?: unknown; p?: { body?: { dataStream?: string } }; f?: string };
        const text = [value.v, value.p?.body?.dataStream, value.f].filter(part => part !== undefined && part !== null).join(' ').trim();
        if (!text) continue;
        parts.push({
          text, label: `${sheet.name} · ${columnName(Number(column))}${Number(row) + 1}`,
          target: { kind: 'cell', sheetId, row: Number(row), column: Number(column) },
        });
      }
    }
  }
  for (const image of handle?.getImageGallery() ?? []) {
    const id = image.resource.id;
    if (!isLocalAsset(id)) continue;
    parts.push({
      assetId: id, text: image.resource.name ?? '', label: '@editor.sheetimage',
      target: image.cell ? { kind: 'cell', sheetId: image.sheetId, row: image.cell.startRow, column: image.cell.startColumn } : undefined,
    });
  }
  return parts;
}

export async function prepare(doc: DocumentNode) {
  const existing = await db.contents.get(doc.id);
  if (existing) return existing;
  const sheetId = crypto.randomUUID();
  const demo = doc.id === 'demo-checklist';
  const cellData = demo ? Object.fromEntries(taskRows.map((row, index) => [
    index, Object.fromEntries(row.map((value, column) => [column, { v: value, s: index === 0
      ? { bl: 1, bg: { rgb: '#29584b' }, cl: { rgb: '#ffffff' } }
      : { bg: { rgb: column === 2 ? (value === 'Charge' ? '#fff0cb' : '#dff1e8') : index % 2 ? '#f5f8f5' : '#ffffff' } } }])),
  ])) : {};
  const snapshot = {
    id: doc.id, name: doc.title, appVersion: '0.25.1', locale: 'enUS', styles: {}, sheetOrder: [sheetId],
    sheets: {
      [sheetId]: { id: sheetId, name: demo ? 'Gear' : t('editor.sheet') + ' 1', rowCount: 1000, columnCount: 100,
        defaultRowHeight: demo ? 32 : 25, defaultColumnWidth: demo ? 160 : 135, cellData },
    },
  } as WorkbookSnapshot;
  const bundle = await createExlsxBaseline(snapshot, doc.id);
  return initializeContent(doc.id, { kind: 'sheet', bundle }, sheetParts(snapshot));
}

export function Surface(props: RuntimeProps) {
  const locale = useLocale();
  const { doc, state, assets, onReady, onSave, onError, onNoteClick, onCreateNote } = props;
  const [session, setSession] = useState<ExlsxCollaborationSession | null>(null);
  const [handle, setHandle] = useState<SpreadsheetEditorHandle | null>(null);
  const [loadError, setLoadError] = useState('');
  useEffect(() => {
    let disposed = false;
    let close = () => {};
    async function open() {
      if (state.kind !== 'sheet') throw new Error(t('error.format'));
      const ydoc = await restoreExlsxDocument(state.bundle);
      const runtime = await createExlsxCollaborationSession({
        doc: ydoc, baseline: state.bundle.baseline, sessionId: crypto.randomUUID(), onError,
      }).catch(error => { ydoc.destroy(); throw error; });
      close = () => { runtime.dispose(); ydoc.destroy(); };
      if (disposed) close();
      else setSession(runtime);
    }
    void open().catch(error => {
      if (!disposed) setLoadError(error instanceof Error ? error.message : t('error.editor'));
    });
    return () => { disposed = true; close(); };
  }, [state, onError]);

  useEffect(() => {
    if (!session || !handle) return;
    let disposed = false;
    let disposeEvents = () => {};
    void session.ready.then(() => {
      if (disposed) return;
      disposeEvents = session.onLocalTransaction(() => {
        queueMicrotask(() => {
          if (disposed) return;
          try {
            onSave({ kind: 'sheet', bundle: session.checkpoint(0) }, sheetParts(handle.getSnapshot(), handle));
          } catch (error) { onError(error); }
        });
      });
      onReady({
        capture: () => captureCellNote(handle),
        reveal: anchor => anchor.kind === 'sheet' ? revealCellNote(handle, anchor.value) : false,
        find: target => {
          if (target.kind !== 'cell' || !handle.getSnapshot().sheets[target.sheetId]) return false;
          handle.revealRange({
            sheetId: target.sheetId, startRow: target.row, endRow: target.row,
            startColumn: target.column, endColumn: target.column,
          }, { select: true });
          return true;
        },
        searchText: (query, matchCase) => findCells(handle, query, matchCase),
        downloads: [{
          label: 'Excel (.xlsx)',
          run: async () => {
            await session.flush();
            return { ...await handle.exportXlsx(), filename: doc.title + '.xlsx' };
          },
        }],
        flush: () => session.flush(),
      });
    }).catch(error => {
      if (!disposed) setLoadError(error instanceof Error ? error.message : t('error.editor'));
    });
    return () => { disposed = true; disposeEvents(); onReady(null); };
  }, [session, handle, doc.title, onReady, onSave, onError]);

  const resourceAdapter = useMemo<ResourceAdapter>(() => ({
    upload: async (file, info, context) => ({ ...await assets.upload(file, context), kind: info.kind }),
    resolve: resource => assets.getUrl(resource.id),
    download: resource => assets.getUrl(resource.id),
  }), [assets]);
  const markers = useMemo(() => anchorsOf(props.notes, 'sheet').map(item => ({
    id: item.id, anchor: item.value, color: '#a56a25',
  })), [props.notes]);
  const menus = useMemo<SpreadsheetMenuExtension[]>(() => [{
    id: 'docnative-cell-annotation',
    title: t('nav.notes'),
    ariaLabel: t('notes.cells'),
    icon: <MessageSquare size={18} />,
    path: 'ribbon.others.others',
    order: 999,
    tone: 'amber',
    requiresEditPermission: false,
    enabled: context => Boolean(context.selection),
    action: context => {
      const target = captureCellNote(handle, context.captureCommentAnchor());
      if (target) onCreateNote(target);
    },
  }], [handle, onCreateNote, locale]);

  if (loadError) throw new Error(loadError);
  if (!session) return <div className="workspace-state">{t('state.document')}</div>;
  // Restored copies have a new library ID. The editor must match the immutable workbook baseline.
  return <SpreadsheetEditor workbookId={session.baseline.workbookId} workbookName={doc.title} locale={locale} colorMode={props.colorMode}
    collaboration={session} autoSave={false} autoFitContent={false} showSaveState={false} showHeader={false}
    toolbarLayout={locale.startsWith('zh') ? 'two-row' : 'classic'} showInsertToolbar={false} menus={menus}
    resourceAdapter={resourceAdapter} commentMarkers={props.notesOpen ? markers : []} activeCommentId={props.activeNote}
    commentHighlightAnchor={props.notesOpen ? markers.find(marker => marker.id === props.activeNote)?.anchor : null}
    onCommentAnchorsClick={({ candidateIds }) => onNoteClick(...candidateIds)} onReady={setHandle} onError={onError}
    style={{ height: '100%', minHeight: 0 }} />;
}
