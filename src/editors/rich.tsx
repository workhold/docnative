import { sampleImage } from './profile';
import { t, useLocale } from '../i18n';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RichTextEditor, type EditorValue, type RichElement, type RichTextEditorHandle } from '@smartdoca/slate';
import { setDocumentTitle } from '@smartdoca/slate/headless';
import { renderKatex } from '@smartdoca/slate/katex';
import { createYjsAdapter, createYjsCommentAnchorAdapter, YjsDocument } from '@smartdoca/slate/yjs';
import { Element, Node } from 'slate';
import * as Y from 'yjs';
import '@smartdoca/slate/style.css';
import { assetBlob, type AssetClient } from '../assets';
import { commitContent, db, initializeContent } from '../db';
import type { Annotation, ContentRecord, DocumentNode } from '../model';
import { captureRichNote, isBlockAnchor, revealRichNote, richAnchorParts, RichBlockNotes, RichCodeNotes, RichNoteAction } from './rich-annotations';
import { planRows } from '../samples';
import { richParts } from './rich-index';
import { RichToolbar } from './rich-toolbar';
import { nativeTextMatches } from './text-matches';
import { anchorsOf, type RuntimeProps } from './types';
import { renameRich, richTitle, titleBlock } from './rich-title';

export async function renameStored(record: ContentRecord, title: string, migrating = false) {
  if (record.state.kind !== 'rich') throw new Error(t('error.format'));
  const ydoc = new Y.Doc();
  const runtime = new YjsDocument(ydoc);
  try {
    const value = runtime.restore(record.state.checkpoint);
    const first = value[0];
    if (record.state.firstLineTitle || (first && 'type' in first && first.type === 'paragraph' && first.title === 'h1')) {
      if (!migrating) {
        // The SDK replaces a whole paragraph. A soft break ends DocNative's title.
        const paragraph = Element.isElement(first) && first.type === 'paragraph' ? Node.string(first) : '';
        const end = paragraph.indexOf('\n');
        setDocumentTitle(runtime, end < 0 ? title : title + paragraph.slice(end));
      }
    } else {
      // Older documents displayed the title outside Slate. Keep their body intact.
      runtime.acceptEditorValue(value, [titleBlock(title), ...value]);
    }
    return commitContent(record.id, record.revision, { kind: 'rich', firstLineTitle: true, checkpoint: Y.encodeStateAsUpdate(ydoc) },
      richParts(runtime.getValue()), richTitle(runtime.getValue()), migrating);
  } finally { runtime.destroy(); ydoc.destroy(); }
}

export async function prepare(doc: DocumentNode, assets: AssetClient) {
  const existing = await db.contents.get(doc.id);
  if (existing) {
    if (existing.state.kind !== 'rich') throw new Error(t('error.format'));
    if (!existing.state.firstLineTitle) {
      await renameStored(existing, doc.title, true);
      return (await db.contents.get(doc.id))!;
    }
    return existing;
  }
  const sample = doc.id === 'demo-plan';
  const paragraph = (id: string, text: string, title?: 'h2') =>
    ({ id, type: 'paragraph' as const, title, children: [{ text }] });
  const value: EditorValue = sample ? planRows.map(([id, text, title]) => paragraph(id, text, title))
    : [paragraph(crypto.randomUUID(), '')];
  value.unshift(titleBlock(doc.title));
  if (sample) {
    const path = await sampleImage(assets);
    if (path) value.push({ id: 'sample-image', type: 'image', path, width: 634, children: [{ text: '' }] });
    value.push(paragraph('closing', ''));
  }
  const ydoc = new Y.Doc();
  const runtime = new YjsDocument(ydoc);
  try {
    runtime.initialize(value);
    const from = planRows.find(([id]) => id === 'gate')![1].indexOf('North Ridge');
    const annotation: Annotation | undefined = sample ? {
      id: 'demo-note-1', docId: doc.id, quote: 'North Ridge',
      body: 'Check the wind forecast here before choosing the high route. The lake trail is a good backup.',
      anchor: { kind: 'rich', value: runtime.createCommentAnchor('gate', from, from + 'North Ridge'.length) },
      createdAt: Date.now(), updatedAt: Date.now(),
    } : undefined;
    return await initializeContent(doc.id, { kind: 'rich', firstLineTitle: true, checkpoint: Y.encodeStateAsUpdate(ydoc) }, richParts(runtime.getValue()), annotation);
  } finally {
    runtime.destroy();
    ydoc.destroy();
  }
}

export function Surface(props: RuntimeProps) {
  const locale = useLocale();
  const { doc, state, assets, onSave, onReady, onNoteClick, onCreateNote, onError } = props;
  const root = useRef<HTMLDivElement>(null);
  const [selectionRevision, setSelectionRevision] = useState(0);
  const [session] = useState(() => {
    if (state.kind !== 'rich') throw new Error(t('error.format'));
    const ydoc = new Y.Doc();
    const runtime = new YjsDocument(ydoc);
    const initialValue = runtime.restore(state.checkpoint);
    return { ydoc, runtime, initialValue, adapter: createYjsAdapter(runtime), commentAdapter: createYjsCommentAnchorAdapter(runtime) };
  });
  const [handle, setHandle] = useState<RichTextEditorHandle | null>(null);
  const capture = useCallback((blockId?: string) => handle ? captureRichNote(handle, session.runtime, root.current, blockId) : null, [handle, session]);
  const resources = useMemo(() => ({
    uploadImage: (file: File, context: { signal: AbortSignal }) => assets.upload(file, context),
    uploadVideo: (file: File, context: { signal: AbortSignal }) => assets.upload(file, context),
    uploadAttachment: (file: File, context: { signal: AbortSignal }) => assets.upload(file, context),
    resolveUrl: assets.getUrl, resolveDownloadUrl: assets.getUrl,
  }), [assets]);
  useEffect(() => {
    const unsubscribe = session.runtime.onLocalUpdate(() => {
      const value = session.runtime.getValue();
      onSave({ kind: 'rich', firstLineTitle: true, checkpoint: Y.encodeStateAsUpdate(session.ydoc) }, richParts(value), richTitle(value));
    });
    return () => {
      unsubscribe();
      session.runtime.destroy();
      session.ydoc.destroy();
    };
  }, [onSave, session]);
  useEffect(() => {
    if (!handle) return;
    onReady({
      capture,
      rename: title => renameRich(handle.editor, title),
      reveal: anchor => anchor.kind === 'rich' && revealRichNote(handle, anchor.value, session.runtime, session.commentAdapter.resolve),
      find: (target, query) => {
        if (target.kind !== 'block') return false;
        const match = query && handle.find(query).find(match => match.blockId === target.blockId);
        return match ? handle.reveal(match) : handle.scrollToBlock(target.blockId, { block: 'center' });
      },
      searchText: (query, matchCase) => nativeTextMatches(handle, query, matchCase),
      downloads: (['docx', 'markdown'] as const).map(format => ({
        label: format === 'docx' ? 'Word (.docx)' : 'Markdown (.md)',
        run: async () => {
          const { exportDocument } = await import('@smartdoca/slate/conversion');
          const signal = new AbortController().signal;
          return exportDocument(session.runtime.getValue(), {
            format, filename: doc.title,
            resources: { signal, resolveResource: async (resource, purpose) => {
              const blob = await assetBlob(resource.path);
              return purpose === 'embed'
                ? { bytes: blob, mimeType: blob.type || resource.mimeType, filename: resource.name }
                : { url: resource.path };
            } },
          });
        },
      })),
    });
    return () => onReady(null);
  }, [capture, doc.title, handle, onReady, session]);
  const notes = useMemo(() => anchorsOf(props.notes, 'rich'), [props.notes]);
  const codeBlocks = useMemo(() => {
    const ids = new Set<string>();
    if (!notes.length) return ids;
    const root: RichElement = { id: 'notes-root', type: 'paragraph', children: session.runtime.getValue() };
    for (const [node] of Node.elements(root)) {
      if (Element.isElement(node) && (node.type === 'code-block' || node.type === 'mermaid')) ids.add(node.id);
    }
    return ids;
  }, [notes, session]);
  const codeNotes = useMemo(() => notes.flatMap(({ id, value }) =>
    !('parts' in value) && codeBlocks.has(value.blockId) ? [{ id, anchor: value }] : [],
  ), [notes, codeBlocks]);
  const textNotes = useMemo(() => notes.flatMap(item => richAnchorParts(item.value).flatMap(part =>
    isBlockAnchor(part) || codeBlocks.has(part.blockId) ? [] : [{ id: item.id, anchor: part }])), [notes, codeBlocks]);
  const comments = useMemo(() => ({
    adapter: session.commentAdapter,
    items: textNotes,
    activeId: props.activeNote,
    onAnchorClick: onNoteClick,
  }), [session, textNotes, props.activeNote, onNoteClick]);
  const blockNotes = useMemo(() => {
    const byBlock = new Map<string, string[]>();
    for (const note of notes) for (const part of richAnchorParts(note.value)) if (isBlockAnchor(part)) {
      const ids = byBlock.get(part.blockId) ?? [];
      byBlock.set(part.blockId, [...ids, note.id]);
    }
    return byBlock;
  }, [notes]);

  return <>
    <RichToolbar handle={handle} onError={onError} />
    <div ref={root} className="dn-rich-host">
      <RichTextEditor firstLineTitle headingFolding className="dn-rich-editor" locale={locale} colorMode={props.colorMode} initialValue={session.initialValue}
        ariaLabel={t('editor.rich')} placeholder={t('editor.placeholder')} formulaRenderer={renderKatex}
        collaboration={session.adapter} comments={comments} resources={resources} onReady={setHandle}
        onChange={() => setSelectionRevision(value => value + 1)} />
      <RichNoteAction host={root} handle={handle} capture={capture} create={onCreateNote} onError={onError} />
      <RichBlockNotes host={root} notes={blockNotes} active={props.activeNote} onClick={onNoteClick} revision={selectionRevision} />
      {handle && codeNotes.length > 0 && <RichCodeNotes host={root} handle={handle} runtime={session.runtime}
        notes={codeNotes} active={props.activeNote} onClick={onNoteClick} revision={selectionRevision} />}
    </div>
  </>;
}
