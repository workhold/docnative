import { t, useLocale } from '../i18n';
import { MessageSquare } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CanvasEditor, type CanvasEditorRef, type CanvasElement, type CanvasResource, type CanvasSelectionAction, type CanvasValue } from '@smartdoca/canvas';
import { CanvasModel } from '@smartdoca/canvas/model';
import '@smartdoca/canvas/style.css';
import { flowText, itinerary } from '../samples';
import { assetBlob, isLocalAsset } from '../assets';
import { db, initializeContent } from '../db';
import type { DocumentNode, SearchPart } from '../model';
import { nativeTextMatches } from './text-matches';
import { anchorsOf, type RuntimeProps } from './types';

export function canvasParts(value: CanvasValue): SearchPart[] {
  const parts: SearchPart[] = [];
  function visit(input: unknown) {
    if (!input || typeof input !== 'object') return;
    const element = input as Record<string, unknown>;
    const data = (element.data ?? {}) as Record<string, unknown>;
    const elementId = typeof element.id === 'string' ? element.id : typeof data.id === 'string' ? data.id : undefined;
    if (elementId) {
      const target = { kind: 'object' as const, elementId };
      const text = typeof element.text === 'string' ? element.text : typeof data.text === 'string' ? data.text : '';
      const assetId = [element.url, element.path, data.path, data.resourcePath, data.assetId].find(isLocalAsset);
      if (text.trim() || assetId) parts.push({ text, label: assetId ? '@editor.canvasimage' : '@editor.object', target, assetId });
    }
    if (Array.isArray(element.children)) element.children.forEach(visit);
  }
  visit(value.scene);
  return parts;
}

export async function prepare(doc: DocumentNode) {
  const existing = await db.contents.get(doc.id);
  if (existing) return existing;
  const value: CanvasValue = {
    version: 1, name: doc.title, updatedAt: new Date(doc.createdAt).toISOString(),
    scene: { children: doc.id === 'demo-flow' ? [
      { tag: 'Text', id: crypto.randomUUID(), x: 112, y: 115, text: flowText[0], fontWeight: 700, fontSize: 38, fill: '#214c40' },
      ...itinerary.flatMap(([day, place, task, time, color], i) => {
        const x = 112 + 270 * i;
        const text = (y: number, value: string, size: number, weight: 400 | 600 | 700 = 400) => ({
          id: crypto.randomUUID(), tag: 'Text', x: x + 22, y, text: value, fontSize: size, fontWeight: weight, fill: '#203f38',
        });
        return [
          { id: crypto.randomUUID(), tag: 'Rect', x, y: 218, width: 230, height: 178, fill: color, cornerRadius: 16 },
          text(244, day + '   /   ' + time, 15, 600), text(287, place, 26, 700), text(339, task, 15),
          ...(i < 2 ? [{ id: crypto.randomUUID(), tag: 'Text', text: '→', x: x + 235, y: 287, fontSize: 30, fill: '#33725b' }] : []),
        ];
      }),
    ] : [] },
  };
  return initializeContent(doc.id, { kind: 'canvas', value }, canvasParts(value));
}

export function Surface(props: RuntimeProps) {
  const locale = useLocale();
  const { doc, state, assets, onReady, onSave, onNoteClick, onCreateNote, onError, onPreviewImage } = props;
  const preview = useCallback((resource: CanvasResource) => {
    if (resource.kind === 'image' && isLocalAsset(resource.path)) onPreviewImage(resource.path);
  }, [onPreviewImage]);
  const ref = useRef<CanvasEditorRef>(null);
  const [model] = useState(() => {
    if (state.kind !== 'canvas') throw new Error(t('error.format'));
    return CanvasModel.initialize(doc.id, state.value);
  });
  const resources = useMemo(() => ({
    uploadImage: (blob: Blob, context: { fileName: string; signal?: AbortSignal }) =>
      assets.upload(blob, { name: context.fileName, signal: context.signal }),
    uploadAttachment: (blob: Blob, context: { fileName: string; signal?: AbortSignal }) =>
      assets.upload(blob, { name: context.fileName, signal: context.signal }),
    resolveUrl: assets.getUrl, resolveDownloadUrl: assets.getUrl, readImage: assetBlob,
  }), [assets]);
  const markers = useMemo(() => anchorsOf(props.notes, 'canvas').map(item => ({
    anchorId: item.id, anchor: item.value, label: t('nav.notes'),
  })), [props.notes, locale]);
  const capture = useCallback((selection: CanvasElement[] = ref.current?.getSelection() ?? []) => {
    const ids = selection.flatMap(element => typeof element.id === 'string' ? [element.id] : []);
    if (!ids.length) return null;
    ref.current?.flush();
    const value = model.captureAnchor(ids);
    const { valid, elementIds } = model.resolveAnchor(value);
    if (!valid) return null;
    const text = selection.map(element => element.text).filter(Boolean).join(' · ');
    return { anchor: { kind: 'canvas' as const, value }, quote: text || t('editor.object') + ' (' + elementIds.length + ')' };
  }, [model]);
  const selectionActions = useMemo<CanvasSelectionAction[]>(() => [{
    id: 'docnative-annotation',
    label: t('notes.annotate'),
    tooltip: t('notes.annotate'),
    icon: <MessageSquare size={18} />,
    visible: selection => selection.length > 0,
    onClick: ({ selection }) => {
      const target = capture(selection);
      if (target) onCreateNote(target);
      else onError(new Error(t('notes.select')));
    },
  }], [capture, onCreateNote, onError, locale]);
  useEffect(() => () => model.dispose(), [model]);
  useEffect(() => {
    onReady({
      capture,
      reveal: anchor => anchor.kind === 'canvas' && Boolean(ref.current?.revealAnchor(anchor.value).revealed),
      find: target => {
        const handle = ref.current;
        if (target.kind !== 'object' || !handle?.revealElements([target.elementId]).revealed) return false;
        handle.select([target.elementId]);
        return true;
      },
      searchText: (query, matchCase) => ref.current ? nativeTextMatches(ref.current, query, matchCase) : null,
      downloads: (['png', 'svg'] as const).map(format => ({
        label: t('common.image') + ' (' + format.toUpperCase() + ')',
        run: async () => {
          const handle = ref.current;
          if (!handle) throw new Error(t('state.document'));
          return handle.exportFile({ format, scope: 'all', filename: doc.title });
        },
      })),
      flush: () => ref.current?.flush(),
    });
    return () => onReady(null);
  }, [doc.title, onReady, capture, locale]);
  return <CanvasEditor ref={ref} colorMode={props.colorMode} locale={locale} autoSave={false} hostManaged mode="edit" showHeader={false}
    model={model} resources={resources} selectionActions={selectionActions} onResourcePreview={preview}
    anchors={props.notesOpen ? markers : []} activeAnchorId={props.activeNote}
    onAnchorClick={event => {
      const ids = markers.filter(marker => model.resolveAnchor(marker.anchor).elementIds.some(id => event.elementIds.includes(id)));
      onNoteClick(event.anchorId, ...ids.map(marker => marker.anchorId));
    }}
    onChange={(value, meta) => { if (meta.source !== 'remote') onSave({ kind: 'canvas', value }, canvasParts(value)); }} />;
}
