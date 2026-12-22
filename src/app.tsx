import { t, useLocale, languageTag } from './i18n';
import {
  Archive, Check, ChevronRight, FileSymlink, ListTree, HardDrive, LibraryBig, LoaderCircle, NotebookPen, Plus, Search,
  ChevronsDownUp, PanelLeftClose, PanelLeftOpen, RotateCcw, Settings, Star, Trash2, X,
} from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { createNode, db, loadImageSettings, moveNode, restoreBranch, toggleFavorite, trashBranch, updateLibraryIndex, type Placement } from './db';
import { EditorPane, type EditorPaneHandle, type Jump, type SaveStatus } from './editor-pane';
import { defaultImageSettings, documentPath, type Annotation, type AnnotationTarget, type DocumentNode, type EditorKind, typeLabel } from './model';
import { useImageRecognition } from './recognition';
import { groupSearchHits, previewLimit, searchLabel, loadSearchParts, recognitionKey, resultLimit, searchLibrary, snippet, type SearchHit, type SearchScope } from './search';
import { CreateDialog, Dialog, MoveDialog } from './ui/dialogs';
import { importFile } from './import-file';
import { BackupDialog } from './ui/backup';
import { CloudButton, useCloudBackup } from './ui/cloud';
import { SettingsDialog } from './ui/settings';
import { EditorDropdowns } from './ui/dropdown';
import { NotesPane, type Draft } from './ui/notes';
import { Tooltips } from './ui/tooltips';
import { TitleField } from './ui/title-field';
import { splitTitleIcon } from './title';
import { editorModules } from './editors/registry';
import { DocumentTree, DocumentIcon } from './ui/tree';
import { readPreference, remember, SidebarResize, useSidebar } from './ui/sidebar';

function RenameForm({ doc, close, rename }: { doc: DocumentNode; close(): void; rename(title: string): Promise<void> }) {
  const [value, setValue] = useState(doc.title);
  const [busy, setBusy] = useState(false);
  return <form onSubmit={event => {
    event.preventDefault();
    if (!value.trim() || busy) return;
    setBusy(true);
    void rename(value.trim()).finally(() => setBusy(false));
  }}>
    <TitleField value={value} onChange={setValue} />
    <div className="dialog-actions"><button type="button" className="dn-button" onClick={close}>{t('common.cancel')}</button>
      <button type="submit" className="dn-button primary" disabled={busy || value.length > 160}>{t('common.save')}</button></div>
  </form>;
}

type View = 'tree' | 'favorites' | 'notes' | 'trash';
type Modal = { kind: 'create'; parent?: DocumentNode } | { kind: 'move' | 'rename' | 'trash'; doc: DocumentNode }
  | { kind: 'backup'; doc?: DocumentNode; cloud?: boolean; history?: boolean } | { kind: 'settings' } | { kind: 'image'; id: string };

const emptyNodes: DocumentNode[] = [];
const emptyNotes: Annotation[] = [];
const colorPreference = window.matchMedia('(prefers-color-scheme: dark)');
const saveLabels = { loading: 'state.open', saved: 'state.saved', saving: 'state.saving', error: 'state.failed' } as const;

function selectedAtStart() {
  return location.hash.startsWith('#doc/') ? location.hash.slice(5) : readPreference('tree.lastDocument') || 'demo-plan';
}

function expandedAtStart(): Set<string> {
  try { return new Set(JSON.parse(readPreference('tree.expanded') ?? '["demo-plan"]')); }
  catch { return new Set(['demo-plan']); }
}

function MarkedText({ text, query }: { text: string; query: string }) {
  const pieces = query.trim().split(/\s+/).filter(Boolean).sort((a, b) => b.length - a.length);
  if (!pieces.length) return text;
  const escaped = pieces.map(value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  return text.split(new RegExp(`(${escaped})`, 'gi')).map((part, index) =>
    index % 2 === 0 ? part : <mark key={index}>{part}</mark>);
}

function useAssetImage(id: string) {
  const image = useLiveQuery(() => db.assets.get(id), [id]);
  const blob = image?.blob;
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!blob) {
      setUrl('');
      return;
    }
    const objectUrl = URL.createObjectURL(blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [blob]);
  return { url, name: image?.name ?? t('common.image') };
}

function SearchThumbnail({ id }: { id: string }) {
  const { url, name } = useAssetImage(id);
  const [failedUrl, setFailedUrl] = useState('');
  if (!url || url === failedUrl) return null;
  return <img className="search-thumbnail" src={url} alt={name} loading="lazy" decoding="async"
    draggable={false} onError={() => setFailedUrl(url)} />;
}

function ImageDialog({ id, close }: { id: string; close(): void }) {
  const { url, name } = useAssetImage(id);
  return <Dialog title={name} close={close}>
    <div className="image-preview">
      {url ? <img src={url} alt={name} /> : <p className="dn-muted">{t('state.image')}</p>}
    </div>
  </Dialog>;
}

export function App() {
  const locale = useLocale();
  const dateFormat = useMemo(() => new Intl.DateTimeFormat(languageTag(), { dateStyle: 'medium', timeStyle: 'short' }), [locale]);
  const library = useLiveQuery(() => db.nodes.toArray());
  const allNotes = useLiveQuery(() => db.annotations.orderBy('updatedAt').reverse().toArray(), [], emptyNotes);
  const settings = useLiveQuery(loadImageSettings, [], defaultImageSettings);
  const ocr = useImageRecognition(settings);
  const sidebar = useSidebar();
  const nodes = useMemo(() => library?.filter(node => !node.trash) ?? emptyNodes, [library]);
  const trash = useMemo(() => library?.filter(node => node.trash?.rootId === node.id)
    .sort((a, b) => b.trash!.at - a.trash!.at) ?? emptyNodes, [library]);
  const byId = useMemo(() => new Map(nodes.map(node => [node.id, node])), [nodes]);
  const notes = useMemo(() => allNotes.filter(note => byId.has(note.docId)), [allNotes, byId]);
  const [selected, setSelected] = useState(selectedAtStart);
  const [expanded, setExpanded] = useState(expandedAtStart);
  const [view, setView] = useState<View>('tree');
  const [query, setQuery] = useState('');
  const [searchScope, setSearchScope] = useState<SearchScope>('all');
  const [resultIndex, setResultIndex] = useState(0);
  const [expandedDocs, setExpandedDocs] = useState<Set<string>>(() => new Set());
  const [noteScope, setNoteScope] = useState<'all' | 'current'>('all');
  const [status, setStatus] = useState<SaveStatus>('loading');
  const [actionSlot, setActionSlot] = useState<HTMLDivElement | null>(null);
  const [colorMode, setColorMode] = useState<'light' | 'dark'>(colorPreference.matches ? 'dark' : 'light');
  const [modal, setModal] = useState<Modal>();
  const [draft, setDraft] = useState<Draft>();
  const [activeNote, setActiveNote] = useState<string>();
  const [noteCandidates, setNoteCandidates] = useState<string[]>([]);
  const [unlocated, setUnlocated] = useState<Set<string>>(new Set());
  const [jump, setJump] = useState<Jump>();
  const [message, setMessage] = useState('');
  const searchField = useRef<HTMLInputElement>(null);
  const sidebarContent = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorPaneHandle>(null);
  const nextJump = useRef(0);
  const navigation = useRef(0);
  const initialized = useRef(false);
  const node = byId.get(selected) ?? nodes.find(item => item.parentId === null);
  const edited = node && t('state.edited', { date: dateFormat.format(node.updatedAt) });
  const currentId = node?.id ?? null;
  const parents = node ? documentPath(byId, node.id).slice(0, -1) : [];
  const currentNotes = useMemo(() => allNotes.filter(note => note.docId === currentId), [allNotes, currentId]);
  const viewingNotes = view === 'notes' && !query.trim();
  const notesOpen = viewingNotes && sidebar.visible;
  const showMarkers = notesOpen || (viewingNotes && sidebar.narrow && Boolean(activeNote));
  const hasDraftText = Boolean(draft?.body.trim());
  const favorites = useMemo(() => nodes.filter(node => node.starredAt).sort((a, b) => b.starredAt - a.starredAt), [nodes]);
  const searchTerm = useDeferredValue(query.trim());
  const searching = Boolean(searchTerm) && searchScope !== 'notes';
  const includeImages = searchScope === 'all' || searchScope === 'images';
  const imageKey = recognitionKey(settings);
  const searchKey = searching ? (includeImages ? imageKey : 'text') : '';
  const loadedSearch = useLiveQuery(async () => searchKey ? {
    key: searchKey, parts: await loadSearchParts(imageKey, includeImages),
  } : null, [searchKey]);
  const searchParts = loadedSearch?.key === searchKey ? loadedSearch.parts : undefined;
  const hits = useMemo(() => searchLibrary(searchTerm, searchScope, byId, searchParts ?? [], notes),
    [searchTerm, searchScope, byId, searchParts, notes, locale]);
  const { groups, results: searchResults } = useMemo(() => groupSearchHits(hits, expandedDocs), [hits, expandedDocs]);
  const highlighted = Math.min(resultIndex, searchResults.length - 1);
  const searchBusy = searchTerm !== query.trim() || (searching && !searchParts);

  useEffect(() => {
    if (highlighted >= 0) document.getElementById('dn-hit-' + highlighted)?.scrollIntoView({ block: 'nearest' });
  }, [highlighted, searchTerm, searchScope, expandedDocs]);

  useEffect(() => {
    if (!library || initialized.current) return;
    initialized.current = true;
    if (!node) return;
    setSelected(node.id);
    setOpen(documentPath(byId, node.id).slice(0, -1).map(parent => parent.id));
    window.history.replaceState(null, '', '#doc/' + node.id);
  }, [library, byId, node]);
  useEffect(() => {
    if (currentId) remember('tree.lastDocument', currentId);
  }, [currentId]);

  useEffect(() => {
    document.title = node ? node.title + ' · DocNative' : 'DocNative';
  }, [node?.title]);

  useEffect(() => {
    const change = () => setColorMode(colorPreference.matches ? 'dark' : 'light');
    colorPreference.addEventListener('change', change);
    return () => colorPreference.removeEventListener('change', change);
  }, []);
  useEffect(() => {
    remember('tree.expanded', JSON.stringify([...expanded]));
  }, [expanded]);
  useEffect(() => {
    if (!message) return;
    const timeout = window.setTimeout(() => setMessage(''), 6500);
    return () => window.clearTimeout(timeout);
  }, [message]);
  useEffect(() => {
    function keydown(event: KeyboardEvent) {
      if (modal || event.isComposing || event.defaultPrevented) return;
      if (event.key === 'Escape' && sidebar.narrow && sidebar.visible && !query) {
        sidebar.closeDrawer();
      }
      if (!event.metaKey && !event.ctrlKey) return;
      if (event.key.toLowerCase() === 'k') {
        event.preventDefault();
        event.stopPropagation();
        sidebar.setVisible(true);
        requestAnimationFrame(() => {
          searchField.current?.focus();
          searchField.current?.select();
        });
      } else if (event.key === '\\') {
        event.preventDefault();
        sidebar.setVisible(!sidebar.visible);
      } else if (event.key.toLowerCase() === 's' && !event.shiftKey) {
        event.preventDefault();
        event.stopPropagation();
        const pane = editor.current;
        if (!pane || !pane.ready) return;
        void pane.flush().then(() => {
          if (pane === editor.current) setMessage(t('state.saved'));
        }).catch(reportError);
      }
    }
    window.addEventListener('keydown', keydown, true);
    return () => window.removeEventListener('keydown', keydown, true);
  }, [modal, sidebar.visible, sidebar.narrow, query]);

  const reportError = useCallback((error: unknown) => {
    setMessage(error instanceof Error ? error.message : t('state.retry'));
  }, []);
  const flush = useCallback(async () => { await editor.current?.flush(); }, []);
  const cloud = useCloudBackup(flush, setMessage);
  const pendingBackup = cloud.pending;
  useEffect(() => window.docnative?.onClose(async () => {
    await pendingBackup.current?.catch(reportError);
    try { await flush(); }
    catch (error) { reportError(error); throw error; }
  }), [reportError, flush, pendingBackup]);
  useEffect(() => { void updateLibraryIndex().catch(reportError); }, [reportError]);

  function setOpen(ids: string[]) { setExpanded(previous => new Set([...previous, ...ids])); }
  const toggleBranch = useCallback((id: string) => {
    setExpanded(previous => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);
  function pickView(next: View) {
    sidebar.setVisible(true);
    setQuery('');
    setView(next);
    setNoteCandidates([]);
    if (next === 'tree') setOpen(parents.map(parent => parent.id));
    if (sidebarContent.current) sidebarContent.current.scrollTop = 0;
    if (next !== 'notes') setActiveNote(undefined);
  }

  async function open(target: DocumentNode, request?: Omit<Extract<Jump, { kind: 'annotation' }>, 'key'> |
    Omit<Extract<Jump, { kind: 'search' }>, 'key'>, fromHistory = false) {
    const ticket = ++navigation.current;
    try {
      if (currentId !== target.id) await editor.current?.flush();
      if (ticket !== navigation.current) return;
      setSelected(target.id);
      if (!fromHistory && location.hash !== '#doc/' + target.id) window.history.pushState(null, '', '#doc/' + target.id);
      if (target.parentId) setOpen(documentPath(byId, target.parentId).map(item => item.id));
      setActiveNote(request?.kind === 'annotation' ? request.note.id : undefined);
      if (currentId !== target.id) setNoteCandidates([]);
      setJump(request ? { ...request, key: ++nextJump.current } : undefined);
      sidebar.closeDrawer();
    } catch (error) {
      if (ticket !== navigation.current) return;
      if (fromHistory && currentId) window.history.replaceState(null, '', '#doc/' + currentId);
      reportError(error);
    }
  }
  useEffect(() => {
    function navigate() {
      const target = byId.get(selectedAtStart());
      if (target) void open(target, undefined, true);
      else if (currentId) window.history.replaceState(null, '', '#doc/' + currentId);
    }
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, [byId, currentId]);

  function openHit(hit: SearchHit) {
    if (hit.note) {
      setNoteScope('current');
      setNoteCandidates([]);
      setQuery('');
      setView('notes');
      void open(hit.doc, { kind: 'annotation', note: hit.note });
    } else {
      void open(hit.doc, { kind: 'search', hit, query: hit.assetId ? '' : searchTerm });
    }
  }
  function locateNote(note: Annotation) {
    const target = byId.get(note.docId);
    if (target) {
      void open(target, { kind: 'annotation', note });
    }
  }
  const noteFromEditor = useCallback((...ids: string[]) => {
    const candidates = [...new Set(ids)].filter(id => currentNotes.some(note => note.id === id && !note.resolvedAt));
    if (!candidates.length) return;
    sidebar.setVisible(true);
    setNoteScope('current');
    setQuery('');
    setView('notes');
    setActiveNote(undefined);
    setNoteCandidates(candidates);
  }, [currentNotes, sidebar.setVisible]);
  const previewImage = useCallback((id: string) => setModal({ kind: 'image', id }), []);
  const onJumpResult = useCallback((request: Jump, ok: boolean) => {
    setJump(current => current?.key === request.key ? undefined : current);
    if (request.kind === 'annotation') {
      setUnlocated(previous => {
        const next = new Set(previous);
        if (ok) next.delete(request.note.id); else next.add(request.note.id);
        return next;
      });
      if (!ok) setMessage(t('notes.missing'));
    } else if (request.hit.assetId && (!ok || !request.hit.target)) {
      previewImage(request.hit.assetId);
    } else if (!ok) setMessage(t('search.stale'));
  }, [previewImage]);

  const createNoteFromEditor = useCallback((target: AnnotationTarget) => {
    if (!currentId) return;
    sidebar.setVisible(true);
    if (hasDraftText) {
      setQuery('');
      setView('notes');
      setMessage(t('notes.draft'));
      return;
    }
    setDraft({ ...target, quote: (target.quote || t('notes.selection')).slice(0, 300), docId: currentId, body: '' });
    setActiveNote(undefined);
    setNoteCandidates([]);
    setNoteScope('current');
    setQuery('');
    setView('notes');
  }, [currentId, hasDraftText, sidebar.setVisible]);
  function composeNote() {
    const target = editor.current?.capture();
    if (target) createNoteFromEditor(target);
    else setMessage(t('notes.select'));
  }
  async function commitNote(value: Draft) {
    if (currentId === value.docId) await editor.current?.flush();
    const now = Date.now();
    const id = value.id ?? crypto.randomUUID();
    const body = value.body.trim();
    if (value.id) {
      if (!await db.annotations.update(id, { body, updatedAt: now })) throw new Error(t('notes.deleted'));
    } else await db.annotations.add({
      id, docId: value.docId, anchor: value.anchor, quote: value.quote, body, createdAt: now, updatedAt: now,
    });
    if (currentId === value.docId) setActiveNote(id);
    setDraft(undefined);
  }
  async function setNoteResolved(note: Annotation, resolved: boolean) {
    try {
      await db.annotations.update(note.id, { resolvedAt: resolved ? Date.now() : undefined });
      if (activeNote === note.id) setActiveNote(undefined);
      setNoteCandidates(previous => previous.filter(id => id !== note.id));
    } catch (error) { reportError(error); }
  }
  async function eraseNote(id: string) {
    try {
      await db.annotations.delete(id);
      if (activeNote === id) setActiveNote(undefined);
      if (draft?.id === id) setDraft(undefined);
      setNoteCandidates(previous => previous.filter(candidate => candidate !== id));
    } catch (error) { reportError(error); }
  }
  async function reattachNote(note: Annotation) {
    if (note.docId !== currentId) return;
    const target = editor.current?.capture();
    if (!target) { setMessage(t('notes.reselect')); return; }
    try {
      await editor.current?.flush();
      await db.annotations.update(note.id, { ...target, quote: target.quote.slice(0, 300), updatedAt: Date.now() });
      setUnlocated(previous => {
        const next = new Set(previous);
        next.delete(note.id);
        return next;
      });
      setActiveNote(note.id);
    } catch (error) { reportError(error); }
  }
  async function arrange(id: string, target: string | null, placement: Placement) {
    await moveNode(id, target, placement);
    if (target) {
      const path = documentPath(byId, target);
      setOpen((placement === 'inside' ? path : path.slice(0, -1)).map(item => item.id));
    }
  }
  async function remove(doc: DocumentNode) {
    try {
      if (draft?.body.trim() && documentPath(byId, draft.docId).some(item => item.id === doc.id)) {
        closeModal();
        pickView('notes');
        setMessage(t('notes.draft'));
        return;
      }
      const containsCurrent = doc.id === currentId || parents.some(parent => parent.id === doc.id);
      if (containsCurrent) await editor.current?.flush();
      await trashBranch(doc.id);
      if (containsCurrent) {
        const fallback = (doc.parentId && byId.get(doc.parentId)) ||
          nodes.find(item => !documentPath(byId, item.id).some(parent => parent.id === doc.id));
        setSelected(fallback?.id ?? '');
        setActiveNote(undefined);
        setJump(undefined);
        window.history.replaceState(null, '', fallback ? '#doc/' + fallback.id : location.pathname);
      }
      if (draft && documentPath(byId, draft.docId).some(item => item.id === doc.id)) setDraft(undefined);
      closeModal();
      setMessage(t('nav.trashed'));
    } catch (error) { reportError(error); }
  }
  async function restore(id: string) {
    try {
      await editor.current?.flush();
      const restored = await restoreBranch(id);
      pickView('tree');
      await open(restored);
      setMessage(t('nav.restored', { name: restored.title }));
    } catch (error) { reportError(error); }
  }
  async function create(kind: EditorKind, title: string, file?: File) {
    if (modal?.kind !== 'create') return;
    await editor.current?.flush();
    const parent = modal.parent;
    const imported = file && await importFile(parent?.id ?? null, kind, title, file,
      !!title && title !== file.name.replace(/\.[^.]+$/, '').slice(0, 150));
    const created = imported?.node ?? await createNode(parent?.id ?? null, kind, title);
    setModal(undefined);
    pickView('tree');
    await open(created);
    if (imported) setMessage([...new Set(imported.warnings.map(w => w.message))].join(' · '));
  }
  async function rename(title: string, doc: DocumentNode) {
    if (title === doc.title) return setModal(undefined);
    try {
      if ((doc.kind === 'rich' || doc.kind === 'markdown') && doc.id === node?.id) {
        const pane = editor.current;
        if (!pane?.ready) throw new Error(t('error.editor'));
        await pane.flush();
        await pane.rename(title);
      } else {
        const record = (doc.kind === 'rich' || doc.kind === 'markdown') && await db.contents.get(doc.id);
        if (record) {
          const module = await editorModules[doc.kind]();
          if (!module.renameStored) throw new Error(t('error.format'));
          await module.renameStored(record, title);
        } else await db.nodes.update(doc.id, { title, updatedAt: Date.now() });
      }
      setModal(undefined);
    }
    catch (error) { reportError(error); }
  }

  const closeModal = () => setModal(undefined);
  return <div className="dn-app-shell" data-theme={colorMode} data-sidebar={sidebar.visible ? 'open' : 'closed'}>
    {sidebar.narrow && sidebar.visible && <button type="button" className="dn-drawer-backdrop" aria-label={t('nav.close')} onClick={sidebar.closeDrawer} />}
    <aside className="dn-sidebar" id="dn-navigation" aria-label={t('nav.library')} inert={!sidebar.visible}>
      <header className="dn-brand"><span className="brand-mark" data-dn-tip="DocNative"><LibraryBig size={19} /></span><span>DocNative</span>
        {sidebar.narrow && <button className="icon-button" type="button" aria-label={t('nav.hide')} onClick={sidebar.closeDrawer}><X size={17} /></button>}
      </header>
      <label className="search-field">
        <Search size={15} data-dn-tip={t('search.prompt')} />
        <input ref={searchField} type="search" value={query} aria-label={t('search.prompt')} placeholder={t('search.prompt')} autoComplete="off"
          role="combobox" aria-expanded={Boolean(query.trim())} aria-controls="dn-search-results" aria-autocomplete="list"
          aria-activedescendant={query.trim() && highlighted >= 0 ? 'dn-hit-' + highlighted : undefined}
          onChange={event => {
            if (!query) setSearchScope('all');
            setExpandedDocs(new Set()); setResultIndex(0); setQuery(event.target.value);
          }}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === 'Escape') { event.preventDefault(); setQuery(''); return; }
            if (!query.trim() || !searchResults.length || searchBusy) return;
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              setResultIndex((highlighted + (event.key === 'ArrowDown' ? 1 : -1) + searchResults.length) % searchResults.length);
            } else if (event.key === 'Enter') {
              event.preventDefault();
              openHit(searchResults[highlighted]);
            }
          }} />
        {query ? <button className="icon-button" type="button" aria-label={t('search.clear')} onClick={() => { setQuery(''); searchField.current?.focus(); }}><X size={13} /></button>
          : <kbd>{navigator.platform.includes('Mac') ? '⌘' : 'Ctrl'} K</kbd>}
      </label>
      <nav className="primary-nav" aria-label={t('nav.views')}>
        {([
          ['tree', ListTree, t('nav.docs')], ['favorites', Star, t('nav.stars')], ['notes', NotebookPen, t('nav.notes')],
        ] as const).map(([mode, Icon, label]) => <button type="button" key={mode} data-dn-tip={label}
          aria-pressed={!query.trim() && view === mode} onClick={() => {
            if (mode === 'notes') setNoteScope('all');
            pickView(mode);
          }}><Icon size={15} />{label}</button>)}
      </nav>
      <div className="sidebar-content" ref={sidebarContent}>
        {query.trim() ? <>
          <div className="sidebar-heading"><h2>{t('search.results')}</h2><span aria-live="polite">{searchBusy ? t('search.busy')
            : hits.length > resultLimit ? resultLimit + '+' : hits.length}</span></div>
          <div className="segmented" aria-label={t('search.scope')}>
            {([['all', t('resources.all')], ['text', t('common.text')], ['images', t('search.images')], ['notes', t('nav.notes')]] as const).map(([scope, label]) =>
              <button type="button" aria-pressed={searchScope === scope} key={scope} onClick={() => {
                setSearchScope(scope); setExpandedDocs(new Set()); setResultIndex(0); searchField.current?.focus();
              }}>{label}</button>)}
          </div>
          {ocr.pending > 0 && includeImages && <p className="sidebar-empty" role="status">{t('settings.pending', { count: ocr.pending })}</p>}
          {!searchBusy && !hits.length && <p className="sidebar-empty">{t('search.empty')}</p>}
          <div className="search-results" id="dn-search-results" role="listbox" aria-label={t('search.results')}>
            {groups.map(({ doc, items, start, total, expanded }) => <div className="search-group" key={doc.id} role="group" aria-label={doc.title}>
              {items.map((hit, offset) => {
                const index = start + offset;
                return <button className="search-result" type="button" key={hit.id}
                  role="option" id={'dn-hit-' + index} aria-selected={index === highlighted} disabled={searchBusy}
                  onClick={() => { setResultIndex(index); openHit(hit); }}>
                  {offset === 0 && <strong><DocumentIcon doc={doc} /><span><MarkedText text={splitTitleIcon(doc.title).text} query={searchTerm} /></span>
                    {total > 1 && <small className="search-count">{total}</small>}
                  </strong>}
                  <span className="search-label">{searchLabel(hit.label)}</span>
                  {hit.assetId && <SearchThumbnail key={hit.assetId} id={hit.assetId} />}
                  {hit.kind !== 'title' && <span><MarkedText text={snippet(hit.text, searchTerm)} query={searchTerm} /></span>}
                </button>;
              })}
              {total > previewLimit && <button type="button" className="search-toggle" aria-expanded={expanded}
                disabled={searchBusy} onClick={() => {
                  const next = new Set(expandedDocs);
                  if (expanded) next.delete(doc.id);
                  else next.add(doc.id);
                  setExpandedDocs(next);
                  setResultIndex(expanded ? start + previewLimit - 1 : start + previewLimit);
                  searchField.current?.focus({ preventScroll: true });
                }}>
                <ChevronRight size={14} />
                {expanded ? t('search.collapse') : t('search.more', { count: total - previewLimit })}
              </button>}
            </div>)}
          </div>
        </> : view === 'favorites' ? <>
          <div className="sidebar-heading"><h2>{t('nav.favorites')}</h2><span>{favorites.length}</span></div>
          {favorites.length === 0 ? <p className="sidebar-empty">{t('nav.empty')}</p> :
            <ul className="favorites-list">
              {favorites.map(item => <li key={item.id}><button type="button" className="favorite-link"
                aria-current={item.id === currentId ? 'page' : undefined} onClick={() => void open(item)}>
                <DocumentIcon doc={item} /><span>{splitTitleIcon(item.title).text}</span>
              </button><button className="icon-button unfavorite" type="button" aria-label={t('nav.unstar') + ' · ' + item.title} title={t('nav.unstar')}
                onClick={() => void toggleFavorite(item.id).catch(reportError)}><Star size={15} fill="currentColor" /></button></li>)}
            </ul>}
        </> : view === 'trash' ? <>
          <div className="sidebar-heading"><h2>{t('nav.trash')}</h2><span>{trash.length}</span></div>
          {!trash.length && <p className="sidebar-empty">{t('nav.bin')}</p>}
          {trash.map(item => <div className="trashed-item" key={item.id}>
            <DocumentIcon doc={item} /><span title={item.title}>{splitTitleIcon(item.title).text}</span>
            <button className="icon-button" type="button" title={t('common.restore')} aria-label={t('common.restore') + ' · ' + item.title}
              onClick={() => void restore(item.id)}><RotateCcw size={15} /></button>
          </div>)}
        </> : view === 'notes' ? <NotesPane notes={notes} nodes={byId} selected={currentId} activeId={activeNote}
          unlocated={unlocated} draft={draft} edit={setDraft} commit={commitNote} deleteNote={eraseNote}
          jump={locateNote} reattach={note => void reattachNote(note)} scope={noteScope}
          setScope={scope => { setNoteScope(scope); setNoteCandidates([]); }} candidateIds={noteCandidates}
          clearCandidates={() => setNoteCandidates([])} create={composeNote} resolve={setNoteResolved} /> : <>
          <div className="sidebar-heading tree-heading"><h2>{t('nav.tree')}</h2>
            <button className="icon-button" type="button" title={t('backup.title')} aria-label={t('backup.title')}
              onClick={() => setModal({ kind: 'backup' })}><Archive size={15} /></button>
            <button className="icon-button" type="button" title={t('nav.collapse')} aria-label={t('nav.collapse')} disabled={!expanded.size}
              onClick={() => setExpanded(new Set())}><ChevronsDownUp size={15} /></button>
            <button className="icon-button" type="button" title={t('nav.new')} aria-label={t('nav.new')}
              onClick={() => setModal({ kind: 'create' })}><Plus size={16} /></button>
          </div>
          {!nodes.length && library && <button className="dn-button" type="button" onClick={() => setModal({ kind: 'create' })}>{t('nav.create')}</button>}
          <DocumentTree nodes={nodes} expanded={expanded} selected={currentId} toggle={toggleBranch}
            select={item => void open(item)} create={parent => setModal({ kind: 'create', parent })}
            action={(kind, doc) => {
              if (kind === 'star') void toggleFavorite(doc.id).catch(reportError);
              else if (kind === 'history') setModal({ kind: 'backup', doc, history: true });
              else setModal({ kind, doc });
            }}
            move={(id, target, placement) => void arrange(id, target, placement).catch(reportError)} />
        </>}
      </div>
      <footer className="sidebar-footer"><span><HardDrive size={15} data-dn-tip={t('nav.local')} />{t('nav.local')}</span>
        <button className="icon-button" type="button" aria-label={t('nav.trash')} title={t('nav.trash')} aria-pressed={view === 'trash' && !query}
          onClick={() => pickView('trash')}><Trash2 size={15} /></button>
        <button className="icon-button" type="button" aria-label={t('common.settings')} title={t('common.settings')}
          aria-haspopup="dialog" onClick={() => setModal({ kind: 'settings' })}><Settings size={17} /></button>
      </footer>
      <SidebarResize />
    </aside>
    <main className="dn-workspace" inert={sidebar.narrow && sidebar.visible}>
      <header className="workspace-header">
        <button className="icon-button sidebar-toggle" type="button" aria-label={sidebar.visible ? t('nav.hide') : t('nav.show')}
          aria-controls="dn-navigation" aria-expanded={sidebar.visible} title={sidebar.visible ? t('nav.hide') : t('nav.show')}
          onClick={() => sidebar.setVisible(!sidebar.visible)}>
          {sidebar.visible ? <PanelLeftClose size={17} /> : <PanelLeftOpen size={17} />}
        </button>
        <nav className="breadcrumbs" aria-label={t('common.documentpath')}>
          {parents.map(parent => <span key={parent.id}><button type="button" title={parent.title}
            onClick={() => void open(parent)}>{parent.title}</button><ChevronRight size={13} /></span>)}
          {node && <button type="button" className="breadcrumb-current" title={t('shell.rename')} onClick={() => setModal({ kind: 'rename', doc: node })}>{node.title}</button>}
          {node && <time dateTime={new Date(node.updatedAt).toISOString()} title={edited}>{edited}</time>}
        </nav>
        <div className="document-actions">
          {node && <>
            <span className="save-state" data-status={status} data-dn-tip={t(saveLabels[status])} aria-live="polite">
              {status === 'saved' ? <Check size={14} /> : status === 'saving' ? <LoaderCircle size={14} className="spinning" /> : null}{t(saveLabels[status])}
            </span>
            <div ref={setActionSlot} className="editor-host-actions" />
            <CloudButton cloud={cloud} settings={() => setModal({ kind: 'backup', cloud: true })} report={reportError} />
            <button className="icon-button star-action" type="button" aria-pressed={Boolean(node.starredAt)}
              aria-label={node.starredAt ? t('nav.unstar') : t('nav.star')} title={node.starredAt ? t('nav.unstar') : t('nav.star')}
              onClick={() => void toggleFavorite(node.id).catch(reportError)}><Star size={17} /></button>
            <button className="icon-button" type="button" aria-label={t('nav.move')} title={t('nav.move')}
              onClick={() => setModal({ kind: 'move', doc: node })}><FileSymlink size={17} /></button>
          </>}
        </div>
      </header>
      {node ? <section className={`editor-stage editor-${node.kind}`} aria-label={typeLabel(node.kind)}>
        <EditorPane key={node.id} ref={editor} doc={node} notes={currentNotes} notesOpen={showMarkers} actionSlot={actionSlot} colorMode={colorMode}
          activeNote={showMarkers ? activeNote : undefined} jump={jump} onStatus={setStatus} onError={reportError}
          onCreateNote={createNoteFromEditor} onNoteClick={noteFromEditor} onJumpResult={onJumpResult} onPreviewImage={previewImage} />
      </section> : <p className="workspace-state">{library ? t('nav.pick') : t('nav.opening')}</p>}
    </main>
    {message && <div role="status" className="dn-notice">{message}<button className="icon-button" type="button" aria-label={t('files.closenotice')} onClick={() => setMessage('')}><X size={14} /></button></div>}
    <EditorDropdowns />
    <Tooltips />
    {modal?.kind === 'backup' && <BackupDialog nodes={nodes} initial={modal.doc} close={closeModal}
      cloud={cloud} startCloud={modal.cloud} startHistory={modal.history} flush={flush} restored={items => {
        closeModal();
        pickView('tree');
        setOpen(items.flatMap(item => item.parentId ? [item.parentId] : []));
        void open(items[0]);
      }} />}
    {modal?.kind === 'create' && <CreateDialog parent={modal.parent} close={closeModal} create={create} />}
    {modal?.kind === 'move' && <MoveDialog doc={modal.doc} nodes={byId} close={closeModal}
      move={async target => { await arrange(modal.doc.id, target, 'inside'); closeModal(); }} />}
    {modal?.kind === 'settings' && <SettingsDialog initial={settings} status={ocr} close={closeModal} />}
    {modal?.kind === 'image' && <ImageDialog id={modal.id} close={closeModal} />}
    {modal?.kind === 'trash' && <Dialog title={t('nav.trashaction')} close={closeModal}>
      <p className="dialog-location">{t('nav.confirm', { name: modal.doc.title })}</p>
      <div className="dialog-actions">
        <button type="button" className="dn-button" onClick={closeModal}>{t('common.cancel')}</button>
        <button type="button" className="dn-button danger" onClick={() => void remove(modal.doc)}>{t('nav.trashaction')}</button>
      </div>
    </Dialog>}
    {modal?.kind === 'rename' && <Dialog title={t('shell.rename')} close={closeModal}>
      <RenameForm doc={modal.doc} close={closeModal} rename={title => rename(title, modal.doc)} />
    </Dialog>}
  </div>;
}
