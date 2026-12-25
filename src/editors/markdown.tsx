import { t, useLocale } from '../i18n';
import { MessageSquare } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CollaborativeMarkdownEditor, createHostMarkdownSession, createMarkdownTextAnchor, encodeMarkdownCheckpoint, exportMarkdownFile, MarkdownPreview,
  getMarkdownText, initializeMarkdownDocument, markdownStateError, observeLocalMarkdownUpdates, Toolbar, type CollaborativeMarkdownEditorHandle,
  type MarkdownSelectionAction, type MarkdownTextAnchor, type ToolbarProps,
} from '@smartdoca/markdown';
import * as Y from 'yjs';
import '@smartdoca/markdown/style.css';
import { isLocalAsset } from '../assets';
import { commitContent, db, initializeContent } from '../db';
import type { ContentRecord, DocumentNode, SearchPart } from '../model';
import { lineTitle } from '../title';
import { renameMarkdown } from './markdown-title';
import { setupText } from '../samples';
import { nativeTextMatches } from './text-matches';
import { anchorsOf, type RuntimeProps } from './types';

const ToolbarSlot = createContext<HTMLElement | null>(null);
function MarkdownToolbar(props: ToolbarProps) {
  const slot = useContext(ToolbarSlot);
  return slot && createPortal(
    <div className="dn-markdown-toolbar" onMouseDown={event => {
      if ((event.target as HTMLElement).closest('button')) event.preventDefault();
    }}>
      <Toolbar {...props} hostActions={undefined} />
    </div>,
    slot,
  );
}
const localChrome = { Header: () => null, Footer: () => null, Toolbar: MarkdownToolbar, Preview: MarkdownPreview };

export function markdownParts(source: string): SearchPart[] {
  const parts: SearchPart[] = [];
  let from = 0;
  for (const line of source.split('\n')) {
    const target = { kind: 'source' as const, from, to: from + line.length };
    const text = line.replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1').trim();
    if (text) parts.push({ text, label: '@toolbar.paragraph', target });
    for (const match of line.matchAll(/!\[([^\]]*)\]\(<?(docnative\/assets\/[a-f0-9]{64})[> )]/g)) {
      if (isLocalAsset(match[2])) parts.push({ text: match[1], label: '@common.image', target, assetId: match[2] });
    }
    from += line.length + 1;
  }
  return parts;
}

export async function renameStored(record: ContentRecord, title: string) {
  if (record.state.kind !== 'markdown') throw new Error(t('error.format'));
  const ydoc = new Y.Doc();
  try {
    Y.applyUpdate(ydoc, record.state.checkpoint);
    if (markdownStateError(ydoc)) throw new Error(t('error.format'));
    const text = getMarkdownText(ydoc);
    renameMarkdown(text, title);
    const source = text.toString();
    return commitContent(record.id, record.revision, { kind: 'markdown', firstLineTitle: true, checkpoint: encodeMarkdownCheckpoint(ydoc) },
      markdownParts(source), lineTitle('markdown', source));
  } finally { ydoc.destroy(); }
}

export async function prepare(doc: DocumentNode) {
  const existing = await db.contents.get(doc.id);
  if (existing?.state.kind === 'markdown' && existing.state.firstLineTitle) return existing;
  const ydoc = new Y.Doc();
  try {
    if (existing) {
      if (existing.state.kind !== 'markdown') throw new Error(t('error.format'));
      Y.applyUpdate(ydoc, existing.state.checkpoint);
      const title = lineTitle('markdown', getMarkdownText(ydoc).toString());
      const state = { ...existing.state, firstLineTitle: true };
      const revision = await commitContent(doc.id, existing.revision, state, existing.parts, title, true);
      return { ...existing, state, revision };
    }
    const initial = '# ' + doc.title + (doc.id === 'demo-setup' ? setupText.slice(setupText.indexOf('\n')) : '\n');
    initializeMarkdownDocument(ydoc, initial);
    return await initializeContent(doc.id, { kind: 'markdown', firstLineTitle: true, checkpoint: encodeMarkdownCheckpoint(ydoc) }, markdownParts(initial));
  } finally { ydoc.destroy(); }
}

export function Surface(props: RuntimeProps) {
  const locale = useLocale();
  const { doc, state, assets, onSave, onReady, onNoteClick, onCreateNote, onError } = props;
  const ref = useRef<CollaborativeMarkdownEditorHandle>(null);
  const [toolbarSlot, setToolbarSlot] = useState<HTMLDivElement | null>(null);
  const [session] = useState(() => {
    if (state.kind !== 'markdown') throw new Error(t('error.format'));
    const ydoc = new Y.Doc();
    Y.applyUpdate(ydoc, state.checkpoint);
    return createHostMarkdownSession({ doc: ydoc, state: 'ready', ready: true, saveState: 'unavailable', epochId: doc.id });
  });
  const resources = useMemo(() => ({
    uploadImage: (file: File, context: { signal: AbortSignal }) => assets.upload(file, context),
    resolveUrl: assets.getUrl, resolveDownloadUrl: assets.getUrl,
  }), [assets]);
  const capture = useCallback((anchor?: MarkdownTextAnchor | null) => {
    const handle = ref.current;
    const value = anchor === undefined ? handle?.captureAnchor() : anchor;
    const range = value && handle?.resolveAnchor(value);
    if (!value || !range) return null;
    return {
      anchor: { kind: 'markdown' as const, value },
      quote: session.text.toString().slice(range.from, range.to),
    };
  }, [session]);
  const selectionActions = useMemo<MarkdownSelectionAction[]>(() => [{
    id: 'docnative-annotation',
    title: t('notes.annotate'),
    icon: <MessageSquare size={18} />,
    onClick: ({ anchor }) => {
      const target = capture(anchor);
      if (target) onCreateNote(target);
      else onError(new Error(t('notes.reselect')));
    },
  }], [capture, onCreateNote, onError, locale]);
  useEffect(() => {
    const stop = observeLocalMarkdownUpdates(session, () => {
      const source = session.text.toString();
      onSave({ kind: 'markdown', firstLineTitle: true, checkpoint: encodeMarkdownCheckpoint(session.doc) }, markdownParts(source), lineTitle('markdown', source));
    });
    return () => {
      stop();
      session.dispose?.();
      session.doc.destroy();
    };
  }, [onSave, session]);
  useEffect(() => {
    onReady({
      capture,
      rename: title => renameMarkdown(session.text, title),
      reveal: anchor => anchor.kind === 'markdown' && Boolean(ref.current?.revealAnchor(anchor.value)),
      find: (target, query) => {
        const handle = ref.current;
        if (!handle || target.kind !== 'source') return false;
        const match = query && handle.find(query).find(item => item.from >= target.from && item.to <= target.to);
        if (match) return handle.reveal(match);
        if (target.to > session.text.length || target.to <= target.from) return false;
        return handle.revealAnchor(createMarkdownTextAnchor(session.text, target.from, target.to));
      },
      searchText: (query, matchCase) => ref.current ? nativeTextMatches(ref.current, query, matchCase) : null,
      downloads: [{
        label: 'Markdown (.md)',
        run: async () => {
          const result = exportMarkdownFile(ref.current?.getMarkdown() ?? session.text.toString(), { fileName: doc.title + '.md' });
          return { ...result, filename: result.fileName };
        },
      }],
    });
    return () => onReady(null);
  }, [doc.title, session, onReady, capture]);
  useEffect(() => {
    const handle = ref.current;
    const markers = anchorsOf(props.notes, 'markdown').map(item => ({ id: item.id, anchor: item.value }));
    handle?.renderAnchors(markers);
    handle?.setActiveAnchor(props.activeNote ?? null);
    return handle?.onAnchorClick(onNoteClick);
  }, [props.notes, props.activeNote, onNoteClick]);

  return <div className="dn-markdown-surface">
    <div ref={setToolbarSlot} className="dn-markdown-toolbar-slot" />
    <ToolbarSlot.Provider value={toolbarSlot}>
      <CollaborativeMarkdownEditor ref={ref} roomId={doc.id} collaboration={session} persistence={false}
        className="dn-markdown-editor" title={doc.title} height="100%" defaultViewMode="split"
        colorMode={props.colorMode} locale={locale} resources={resources} components={localChrome}
        selectionToolbar selectionActions={selectionActions} />
    </ToolbarSlot.Provider>
  </div>;
}
