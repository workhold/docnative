import { t, languageTag } from '../i18n';
import { ArrowRight, ArrowUpToLine, LoaderCircle, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { documentPath, editorKinds, type DocumentNode, type EditorKind, typeLabel } from '../model';
import { formats } from '../import-file';
import { TitleField } from './title-field';
import { splitTitleIcon } from '../title';
import { DocumentIcon, TypeIcon } from './tree';

function errorMessage(error: unknown) { return error instanceof Error ? error.message : t('state.retry'); }

export function Dialog({ title, close, children }: { title: string; close(): void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    element?.querySelector<HTMLInputElement>('[data-initial-focus]')?.focus();
    return () => element?.close();
  }, []);
  return <dialog className="dn-dialog" ref={dialog} aria-label={title} onCancel={event => { event.preventDefault(); close(); }}
    onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <div className="dialog-content">
      <header className="dialog-header"><h2>{title}</h2><button type="button" className="icon-button"
        aria-label={t('common.close')} onClick={close}><X size={17} /></button></header>
      {children}
    </div>
  </dialog>;
}

export function CreateDialog({ parent, close, create }: {
  parent?: DocumentNode;
  close(): void;
  create(kind: EditorKind, title: string, file?: File): Promise<void>;
}) {
  const [kind, setKind] = useState<EditorKind>('rich');
  const [upload, setUpload] = useState(false);
  const [file, setFile] = useState<File>();
  const nameInput = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || title.length > 160 || (upload && !file)) return;
    setBusy(true);
    try { await create(kind, title.trim(), upload ? file : undefined); }
    catch (error) { setError(errorMessage(error)); setBusy(false); }
  }
  return <Dialog title={parent ? t('nav.child') : t('nav.new')} close={() => { if (!busy) close(); }}>
    {parent && <p className="dialog-location"><DocumentIcon doc={parent} />{t('nav.under', { name: splitTitleIcon(parent.title).text })}</p>}
    <form onSubmit={submit}>
      <fieldset className="file-fields" disabled={busy}>
        <div className="segmented">
          <button type="button" aria-pressed={!upload} onClick={() => { setUpload(false); setFile(undefined); setError(''); }}>{t('files.blank')}</button>
          <button type="button" aria-pressed={upload} onClick={() => { setUpload(true); setError(''); }}>{t('files.upload')}</button>
        </div>
        <div className="type-options" aria-label={t('common.type')}>
          {editorKinds.map(item =>
            <button type="button" key={item} aria-pressed={kind === item} onClick={() => {
              if (item !== kind) { setFile(undefined); setError(''); }
              setKind(item);
              nameInput.current?.focus();
            }}>
              <TypeIcon kind={item} size={19} />{typeLabel(item)}
            </button>)}
        </div>
        {upload && <label className="dn-field">{formats[kind].split(',').join(', ')}
          <input key={kind} type="file" accept={formats[kind]} required onChange={event => {
            const picked = event.target.files?.[0];
            setFile(picked);
            setError('');
            if (picked) setTitle(picked.name.replace(/\.[^.]+$/, '').slice(0, 150));
          }} />
          {kind === 'canvas' ? t('files.layer') : file?.name.toLowerCase().endsWith('.pdf') ? t('files.pdf') : null}
        </label>}
        <TitleField inputRef={nameInput} value={title} onChange={setTitle} placeholder={t('nav.untitled', { type: typeLabel(kind) })} />
        {error && <p className="field-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="dn-button" onClick={close}>{t('common.cancel')}</button>
          <button type="submit" className="dn-button primary" disabled={busy || title.length > 160 || (upload && !file)}>
            {upload ? t('files.import') : t('files.create')}
            {busy ? <LoaderCircle className="spinning" size={15} /> : <ArrowRight size={15} />}
          </button>
        </div>
      </fieldset>
    </form>
  </Dialog>;
}

export function MoveDialog({ doc, nodes, close, move }: {
  doc: DocumentNode; nodes: Map<string, DocumentNode>; close(): void; move(target: string | null): Promise<void>;
}) {
  const [query, setQuery] = useState('');
  const [choice, setChoice] = useState(doc.parentId ?? '');
  const list = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const destinations = useMemo(() => [
    { id: '', label: t('move.top'), doc: null },
    ...Array.from(nodes.values()).flatMap(item => {
      const path = documentPath(nodes, item.id);
      if (path.some(node => node.id === doc.id)) return [];
      return [{ id: item.id, doc: item, label: path.map(node => node === item ? splitTitleIcon(node.title).text : node.title).join(' / ') }];
    }).sort((a, b) => a.label.localeCompare(b.label, languageTag())),
  ], [nodes, doc.id]);
  const term = query.trim().toLowerCase();
  const options = destinations.filter(item => item.label.toLowerCase().includes(term));
  const index = options.findIndex(item => item.id === choice);
  const target = options[index]?.id;
  const canMove = target !== undefined && target !== (doc.parentId ?? '') && !busy;
  useEffect(() => {
    list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
  }, [index, query]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!canMove) return;
    setBusy(true);
    try { await move(target || null); }
    catch (error) { setError(errorMessage(error)); setBusy(false); }
  }
  return <Dialog title={t('nav.move')} close={close}>
    <p className="dialog-location"><DocumentIcon doc={doc} />{splitTitleIcon(doc.title).text}</p>
    <form onSubmit={submit}>
      <label className="dn-field">{t('files.moveto')}<input type="search" role="combobox" data-initial-focus placeholder={t('move.query')} value={query}
          aria-controls="move-options" aria-expanded="true" aria-activedescendant={index >= 0 ? 'move-' + index : undefined}
          onChange={event => {
            const value = event.target.value;
            const first = destinations.find(item => item.label.toLowerCase().includes(value.trim().toLowerCase()));
            setQuery(value);
            setChoice(value.trim() ? first?.id ?? '' : doc.parentId ?? '');
          }}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing || !options.length || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
            event.preventDefault();
            setChoice(options[(index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length].id);
          }} />
      </label>
      <div ref={list} className="move-options" role="listbox" id="move-options" aria-label={t('doc.move')}>
        {!options.length && <p className="sidebar-empty">{t('move.empty')}</p>}
        {options.map((item, i) => <button type="button" role="option" tabIndex={-1} key={item.id}
          id={'move-' + i} aria-selected={index === i} onMouseDown={event => event.preventDefault()}
          onClick={() => setChoice(item.id)}>
          {item.doc ? <DocumentIcon doc={item.doc} /> : <ArrowUpToLine size={16} />}<span>{item.label}</span>
          {item.id === (doc.parentId ?? '') && <small>{t('move.current')}</small>}
        </button>)}
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="dialog-actions"><button type="button" className="dn-button" onClick={close}>{t('common.cancel')}</button>
        <button type="submit" className="dn-button primary" disabled={!canMove}>{t('files.move')}</button></div>
    </form>
  </Dialog>;
}
