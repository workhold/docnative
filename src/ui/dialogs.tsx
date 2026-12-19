import { t, useLocale, languageTag, localeNames, setLocale } from '../i18n';
import { ArrowRight, FolderInput, Settings2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { db } from '../db';
import { documentPath, type AssetRecord, type DocumentNode, type ImageSettings, type NodeKind, typeLabel } from '../model';
import { modelEndpoint } from '../recognition';
import { TypeIcon } from './tree';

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
  create(kind: NodeKind, title: string): Promise<void>;
}) {
  const [kind, setKind] = useState<NodeKind>('rich');
  const nameInput = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try { await create(kind, title.trim()); }
    catch (error) { setError(errorMessage(error)); setBusy(false); }
  }
  return <Dialog title={parent ? t('nav.child') : t('nav.new')} close={close}>
    {parent && <p className="dialog-location"><TypeIcon kind={parent.kind} />{t('nav.under', { name: parent.title })}</p>}
    <form onSubmit={submit}>
      <div className="type-options" aria-label={t('common.type')}>
        {(['rich', 'markdown', 'sheet', 'canvas', 'slides', 'folder'] as const).map(item =>
          <button type="button" key={item} aria-pressed={kind === item} onClick={() => {
            setKind(item);
            nameInput.current?.focus();
          }}>
            <TypeIcon kind={item} size={19} />{typeLabel(item)}
          </button>)}
      </div>
      <label className="dn-field">{t('common.name')}<input data-initial-focus ref={nameInput} value={title} placeholder={t('nav.untitled', { type: typeLabel(kind) })} maxLength={150} onChange={event => setTitle(event.target.value)} />
      </label>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="dialog-actions">
        <button type="button" className="dn-button" onClick={close}>{t('common.cancel')}</button>
        <button type="submit" className="dn-button primary" disabled={busy}>{t('files.create')}<ArrowRight size={15} /></button>
      </div>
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
    { id: '', label: t('nav.local'), kind: 'folder' as const },
    ...Array.from(nodes.values()).flatMap(item => {
      const path = documentPath(nodes, item.id);
      if (path.some(node => node.id === doc.id)) return [];
      return [{ id: item.id, kind: item.kind, label: path.map(node => node.title).join(' / ') }];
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
    <p className="dialog-location"><FolderInput size={16} />{doc.title}</p>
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
          <TypeIcon kind={item.kind} /><span>{item.label}</span>
          {item.id === (doc.parentId ?? '') && <small>{t('move.current')}</small>}
        </button>)}
      </div>
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="dialog-actions"><button type="button" className="dn-button" onClick={close}>{t('common.cancel')}</button>
        <button type="submit" className="dn-button primary" disabled={!canMove}>{t('files.move')}</button></div>
    </form>
  </Dialog>;
}

export function SettingsDialog({ initial, status, close }: {
  initial: ImageSettings;
  status: { pending: number; failed: AssetRecord[] };
  close(): void;
}) {
  const locale = useLocale();
  const [settings, setSettings] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  function update<K extends keyof ImageSettings>(key: K, value: ImageSettings[K]) {
    setSettings(previous => ({ ...previous, [key]: value }));
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const vision = settings.provider !== 'ocr';
      const model = settings.model.trim();
      const endpoint = vision ? modelEndpoint(settings.endpoint) : settings.endpoint;
      if (vision && (!model || /(?:[-:]cloud)(?:$|[:/])/i.test(model))) throw new Error(t('error.model'));
      await db.settings.put({ id: 'images', value: { ...settings, endpoint, model } });
      close();
    } catch (error) { setError(errorMessage(error)); setBusy(false); }
  }
  async function retry() {
    try {
      await db.transaction('rw', db.assets, async () => {
        for (const asset of status.failed) {
          const latest = await db.assets.get(asset.id);
          if (latest?.recognition?.error) await db.assets.update(asset.id, { recognition: undefined });
        }
      });
    } catch (error) { setError(errorMessage(error)); }
  }
  return <Dialog title={t('common.settings')} close={close}>
    <form onSubmit={submit}>
      <label className="dn-field">{t('common.language')}
        <select value={locale} onChange={event => setLocale(event.target.value)}>
          {Object.entries(localeNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <p className="dialog-location"><Settings2 size={16} />{t('settings.recognition')}</p>
      <label className="dn-field">{t('settings.provider')}<select value={settings.provider} onChange={event => update('provider', event.target.value as ImageSettings['provider'])}>
        <option value="ocr">{t('settings.ocr')}</option><option value="vision">{t('settings.model')}</option><option value="both">{t('settings.both')}</option>
      </select></label>
      {settings.provider !== 'vision' && <label className="dn-field">{t('settings.languages')}<select
        value={settings.languages} onChange={event => update('languages', event.target.value as ImageSettings['languages'])}>
        <option value="chi_sim+eng">{t('settings.bilingual')}</option><option value="eng">{t('settings.english')}</option>
      </select></label>}
      {settings.provider !== 'ocr' && <>
        <label className="dn-field">{t('settings.endpoint')}<input value={settings.endpoint} onChange={event => update('endpoint', event.target.value)} required /></label>
        <label className="dn-field">{t('settings.name')}<input value={settings.model} placeholder={t('settings.hint')} onChange={event => update('model', event.target.value)} required /></label>
      </>}
      {status.pending > 0 && <p className="dn-muted" role="status">{t('settings.pending', { count: status.pending })}</p>}
      {status.failed.length > 0 && <div className="recognition-error"><p className="field-error">{t('settings.failed', { count: status.failed.length })}</p>
        <button className="dn-button" type="button" onClick={() => void retry()}>{t('settings.retry')}</button></div>}
      {error && <p className="field-error" role="alert">{error}</p>}
      <div className="dialog-actions"><button type="button" className="dn-button" onClick={close}>{t('common.cancel')}</button>
        <button type="submit" className="dn-button primary" disabled={busy}>{t('settings.save')}</button></div>
    </form>
  </Dialog>;
}
