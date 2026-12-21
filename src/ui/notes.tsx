import { t, languageTag } from '../i18n';
import { ArrowUpRight, CircleCheck, MessageSquare, PencilLine, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Annotation, AnnotationTarget, DocumentNode } from '../model';
import { splitTitleIcon } from '../title';
import { DocumentIcon } from './tree';

export interface Draft extends AnnotationTarget {
  docId: string;
  id?: string;
  body: string;
}

const dateFormat = () => new Intl.DateTimeFormat(languageTag(), { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });

interface Props {
  notes: Annotation[];
  nodes: ReadonlyMap<string, DocumentNode>;
  selected: string | null;
  activeId?: string;
  unlocated: ReadonlySet<string>;
  draft?: Draft;
  edit(draft?: Draft): void;
  commit(draft: Draft): Promise<void>;
  deleteNote(id: string): Promise<void>;
  jump(note: Annotation): void;
  reattach(note: Annotation): void;
  resolve(note: Annotation, resolved: boolean): Promise<void>;
  create(): void;
  candidateIds: string[];
  clearCandidates(): void;
  scope: 'all' | 'current';
  setScope(value: 'all' | 'current'): void;
}

export function NotesPane(props: Props) {
  const { notes, nodes, selected, activeId, unlocated, draft, edit, commit, jump, scope, setScope, candidateIds } = props;
  const [confirmDelete, setConfirmDelete] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [resolved, setResolved] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const inScope = notes.filter(note => scope === 'all' || note.docId === selected);
  const inspectingPosition = candidateIds.length > 0;
  const resolvedCount = inScope.filter(note => note.resolvedAt).length;
  const showResolved = resolved && !inspectingPosition;
  const visible = inspectingPosition
    ? inScope.filter(note => candidateIds.includes(note.id) && !note.resolvedAt)
    : inScope.filter(note => Boolean(note.resolvedAt) === showResolved);
  const focusedId = activeId ?? candidateIds[0];
  useEffect(() => {
    if (focusedId) list.current?.querySelector(`[data-note-id="${CSS.escape(focusedId)}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [focusedId, inspectingPosition]);
  useEffect(() => {
    if (!draft) return;
    if (!draft.id) setResolved(false);
    setError('');
    input.current?.focus();
    input.current?.scrollIntoView({ block: 'nearest' });
  }, [draft?.id, draft?.docId]);
  function editNote(note: Annotation) {
    if (draft && draft.id !== note.id && draft.body.trim()) {
      setError(t('notes.draft'));
      input.current?.focus();
      input.current?.scrollIntoView({ block: 'center' });
      return;
    }
    if (draft?.id === note.id) { input.current?.focus(); return; }
    edit({ docId: note.docId, id: note.id, anchor: note.anchor, quote: note.quote, body: note.body });
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !draft?.body.trim()) return;
    setBusy(true);
    setError('');
    try { await commit(draft); }
    catch (error) { setError(error instanceof Error ? error.message : t('notes.error')); }
    finally { setBusy(false); }
  }
  return <>
    <div className="sidebar-heading note-pane-heading">
      <h2>{showResolved ? t('notes.done') : t('nav.notes')}</h2><span>{visible.length}</span>
      <button className="icon-button" type="button" aria-label={showResolved ? t('notes.open') : t('notes.done') + ' (' + resolvedCount + ')'}
        aria-pressed={showResolved} title={showResolved ? t('notes.open') : t('notes.done')}
        onClick={() => { props.clearCandidates(); setResolved(!showResolved); }}>
        {showResolved ? <RotateCcw size={15} /> : <CircleCheck size={15} />}
      </button>
      <button className="icon-button" type="button" aria-label={t('notes.add')} title={t('notes.annotate')}
        onMouseDown={event => event.preventDefault()} onClick={props.create}><Plus size={16} /></button>
    </div>
    <div className="segmented" aria-label={t('notes.scope')}>
      <button type="button" aria-pressed={scope === 'all'} onClick={() => setScope('all')}>{t('notes.all')}</button>
      <button type="button" aria-pressed={scope === 'current'} onClick={() => setScope('current')}>{t('notes.current')}</button>
    </div>
    {inspectingPosition && <div className="note-candidates">
      <span>{t('notes.here')}</span><button type="button" onClick={() => { props.clearCandidates(); setResolved(false); }}>{t('notes.list')}</button>
    </div>}
    <div className="note-list" ref={list}>
      {draft && <form className="note-card note-draft" onSubmit={save}>
        <div className="note-header"><span className="note-avatar"><MessageSquare size={14} /></span>
          <strong>{draft.id ? t('notes.edit') : t('notes.add')} · {nodes.get(draft.docId)?.title}</strong></div>
        <blockquote>{draft.quote}</blockquote>
        <textarea ref={input} key={draft.id ?? draft.docId} rows={3} autoFocus aria-label={t('notes.body')} placeholder={t('notes.write')}
          disabled={busy} onKeyDown={event => {
            if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
          value={draft.body} maxLength={8000} onChange={event => edit({ ...draft, body: event.target.value })} />
        {error && <p role="alert" className="field-error">{error}</p>}
        <div className="draft-actions"><button type="button" className="dn-button" disabled={busy} onClick={() => edit(undefined)}>{t('common.cancel')}</button>
          <button type="submit" className="dn-button primary" title={t('notes.save') + ' (⌘ / Ctrl + Enter)'} disabled={busy || !draft.body.trim()}>{t('notes.save')}</button></div>
      </form>}
      {visible.map(note => {
        const node = nodes.get(note.docId);
        if (!node) return null;
        return <article className="note-card" key={note.id} data-note-id={note.id} data-active={note.id === activeId || undefined}>
          <button type="button" className="note-jump" onClick={() => jump(note)} aria-label={t('notes.jump', { quote: note.quote })}>
            <span className="note-header">
              <span className="note-avatar"><DocumentIcon doc={node} size={14} /></span>
              <strong>{splitTitleIcon(node.title).text}</strong>
              <ArrowUpRight size={14} className="note-arrow" />
            </span>
            <span className="note-quote">{note.quote}</span>
            <span className="note-content">{note.body}</span>
          </button>
          <footer className="note-footer">
            <time dateTime={new Date(note.updatedAt).toISOString()}>{dateFormat().format(note.updatedAt)}</time>
            {unlocated.has(note.id) && <span className="note-lost">{t('notes.lost')}</span>}
            <button type="button" className="icon-button" aria-label={t('notes.edit')} title={t('notes.edit')} disabled={busy}
              onClick={() => editNote(note)}><PencilLine size={13} /></button>
            <button type="button" className="icon-button" aria-label={note.resolvedAt ? t('notes.reopen') : t('notes.resolve')}
              title={note.resolvedAt ? t('notes.reopen') : t('notes.resolve')}
              onClick={() => void props.resolve(note, !note.resolvedAt)}>
              {note.resolvedAt ? <RotateCcw size={13} /> : <CircleCheck size={13} />}
            </button>
            <button type="button" className="icon-button" aria-label={t('notes.delete')} title={t('notes.delete')} disabled={busy || draft?.id === note.id}
              onClick={() => setConfirmDelete(note.id)}><Trash2 size={13} /></button>
          </footer>
          {unlocated.has(note.id) && note.docId === selected && <button type="button" className="dn-button"
            onMouseDown={event => event.preventDefault()} onClick={() => props.reattach(note)}>{t('notes.attach')}</button>}
          {confirmDelete === note.id && <div className="draft-actions">
            <button type="button" className="dn-button" onClick={() => setConfirmDelete(undefined)}>{t('common.cancel')}</button>
            <button type="button" className="dn-button danger" onClick={() => void props.deleteNote(note.id).then(() => setConfirmDelete(undefined))}>{t('notes.delete')}</button>
          </div>}
        </article>;
      })}
      {!visible.length && !draft && <p className="sidebar-empty">{showResolved ? t('notes.emptydone') : t('notes.empty')}</p>}
    </div>
  </>;
}
