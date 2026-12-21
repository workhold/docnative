import { t, useLocale } from '../i18n';
import { MessageSquare } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PresentationWorkspace, type CommentAnchor, type PresentationDocument, type PresentationWorkspaceHandle } from '@smartdoca/slides';
import { createId, pxToEmu, createPresentation, createTextElement, createYDocument, findText, isLocalContentOrigin, readDocument, replaceMatches, resolveAnchor } from '@smartdoca/slides/core';
import '@smartdoca/slides/styles.css';
import * as Y from 'yjs';
import { proposalText } from '../samples';
import { sampleImage } from './profile';
import { assetDataUrl, isLocalAsset, type AssetClient } from '../assets';
import { db, initializeContent } from '../db';
import type { DocumentNode, SearchPart } from '../model';
import { textMatches } from './text-matches';
import { anchorsOf, type RuntimeProps } from './types';

export function slideParts(doc: PresentationDocument): SearchPart[] {
  const parts: SearchPart[] = [];
  for (const [index, slideId] of doc.slideOrder.entries()) {
    const slide = doc.slides[slideId];
    for (const elementId of slide.elementOrder) {
      const element = slide.elements[elementId];
      const text = element.type === 'text'
        ? element.paragraphs.map(line => line.children.map(child => child.text).join('')).join('\n')
        : element.type === 'image' ? element.alt ?? '' : element.name ?? '';
      const assetId = element.type === 'image' && isLocalAsset(element.assetId) ? element.assetId : undefined;
      if (text.trim() || assetId) parts.push({
        text, assetId, label: '@slide:' + (index + 1),
        target: { kind: 'slide-object', slideId, elementId },
      });
    }
  }
  return parts;
}

export async function prepare(doc: DocumentNode, assets: AssetClient) {
  const existing = await db.contents.get(doc.id);
  if (existing) return existing;
  const value = createPresentation();
  value.id = doc.id;
  value.title = doc.title;
  // The SDK seeds the first slide with a fixed-language title and subtitle.
  const page = value.slides[value.slideOrder[0]];
  page.elements = {};
  page.elementOrder = [];
  if (doc.id === 'demo-brief') {
    page.background = '#deeee9';
    const image = await sampleImage(assets);
    const frame = (x: number, y: number, w: number, h: number) =>
      ({ x: pxToEmu(x), y: pxToEmu(y), width: pxToEmu(w), height: pxToEmu(h), rotation: 0 });
    if (image) {
      const id = createId('image');
      page.elements[id] = { type: 'image', id, assetId: image, transform: frame(0, 288, 1280, 432) };
      page.elementOrder.push(id);
    }
    proposalText.forEach((line, i) => {
      const text = createTextElement(line);
      text.transform = frame(52, [42, 98, 213][i], 1150, [45, 112, 58][i]);
      text.fill = ['#39705e', '#193e35', '#345e53'][i];
      text.paragraphs[0].children[0] = { text: line, fontSize: [17, 64, 25][i], bold: i !== 2, color: text.fill };
      page.elements[text.id] = text;
      page.elementOrder.push(text.id);
    });
  }
  const ydoc = createYDocument(value);
  try {
    return await initializeContent(doc.id, { kind: 'slides', checkpoint: Y.encodeStateAsUpdate(ydoc) }, slideParts(value));
  } finally { ydoc.destroy(); }
}

export function Surface(props: RuntimeProps) {
  const locale = useLocale();
  const { assets, state, doc, onReady, onSave, onNoteClick, onCreateNote, onError } = props;
  const ref = useRef<PresentationWorkspaceHandle>(null);
  const [panels, setPanels] = useState({ slides: true, properties: false, notes: false });
  const [presenting, setPresenting] = useState(false);
  const [ydoc] = useState(() => {
    if (state.kind !== 'slides') throw new Error(t('error.format'));
    const doc = new Y.Doc();
    Y.applyUpdate(doc, state.checkpoint);
    return doc;
  });
  const resources = useMemo(() => ({
    uploadImage: async (file: File, context: { signal: AbortSignal }) => {
      const bitmap = await createImageBitmap(file);
      try {
        const { id } = await assets.upload(file, context);
        return { id, width: bitmap.width, height: bitmap.height };
      } finally { bitmap.close(); }
    },
    resolveUrl: assets.peekUrl,
  }), [assets]);
  const markers = useMemo(() => anchorsOf(props.notes, 'slides').map(item => ({
    id: item.id, anchor: item.value,
  })), [props.notes]);
  const capture = useCallback((value = ref.current?.captureAnchor()) => {
    if (!value || !resolveAnchor(ydoc, value)) return null;
    const document = readDocument(ydoc);
    const position = document.slideOrder.indexOf(value.slideId);
    const slide = document.slides[value.slideId];
    const element = 'elementId' in value ? slide.elements[value.elementId] : undefined;
    const text = element?.type === 'text'
      ? element.paragraphs.map(line => line.children.map(child => child.text).join('')).join(' ')
      : element?.name;
    const place = t('editor.slide', { page: position + 1 });
    return {
      anchor: { kind: 'slides' as const, value },
      quote: value.type === 'slide' ? place : `${place} · ${text?.trim() || t('editor.selected')}`,
    };
  }, [ydoc]);
  const renderComment = useCallback((anchor: CommentAnchor) => presenting ? null : (
    <button className="ppt-comment-action dn-selection-note" type="button" title={t('notes.annotate')} aria-label={t('notes.annotate')}
      onMouseDown={event => event.preventDefault()} onClick={() => {
        const target = capture(anchor);
        if (target) onCreateNote(target);
        else onError(new Error(t('notes.reselect')));
      }}>
      <MessageSquare size={19} />
    </button>
  ), [presenting, capture, onCreateNote, onError]);
  useEffect(() => () => ydoc.destroy(), [ydoc]);
  useEffect(() => {
    function save(_update: Uint8Array, origin: unknown) {
      if (isLocalContentOrigin(origin)) onSave({ kind: 'slides', checkpoint: Y.encodeStateAsUpdate(ydoc) }, slideParts(readDocument(ydoc)));
    }
    ydoc.on('update', save);
    onReady({
      capture,
      reveal: anchor => anchor.kind === 'slides' && Boolean(ref.current?.revealAnchor(anchor.value)),
      find: target => target.kind === 'slide-object' && Boolean(ref.current?.revealAnchor({
        type: 'element', slideId: target.slideId, elementId: target.elementId,
      })),
      searchText: (query, matchCase) => {
        ref.current?.commitTextEdit();
        const matches = findText(ydoc, query, { caseSensitive: matchCase });
        return textMatches(matches, match => ref.current?.revealAnchor(match.anchor),
          (match, value) => replaceMatches(ydoc, [match], value) > 0, value => replaceMatches(ydoc, matches, value));
      },
      downloads: [{
        label: 'PowerPoint (.pptx)',
        run: async () => {
          ref.current?.commitTextEdit();
          const { exportPptx } = await import('@smartdoca/slides/pptx');
          return exportPptx({ ...readDocument(ydoc), title: doc.title }, assetDataUrl);
        },
      }],
      present: () => setPresenting(true),
      flush: () => ref.current?.commitTextEdit(),
    });
    return () => { ydoc.off('update', save); onReady(null); };
  }, [ydoc, doc.title, onReady, onSave, capture]);
  return <PresentationWorkspace ref={ref} document={ydoc} locale={locale} colorMode={props.colorMode}
    chrome="embedded" panels={panels} onPanelsChange={setPanels} resources={resources}
    presentation={presenting} onPresentationChange={setPresenting}
    renderCommentAction={renderComment} commentMarkers={!presenting && props.notesOpen ? markers : []}
    activeCommentId={presenting ? undefined : props.activeNote}
    onCommentAnchorClick={candidates => onNoteClick(...candidates.map(candidate => candidate.id))} />;
}
