import { useMemo, useState } from 'react';
import { CloudUpload, Download, History, Upload, LoaderCircle } from 'lucide-react';
import { backupCatalog, createBackup, restoreBackup, selectedTree, treeRows } from '../backup';
import { restoreCloudVersion, type CloudVersion } from '../history';
import type { Destination } from '../cloud';
import { t } from '../i18n';
import type { DocumentNode } from '../model';
import { Dialog } from './dialogs';
import { saveFile } from './editor-controls';
import { splitTitleIcon } from '../title';
import { DocumentIcon } from './tree';
import { CloudPanel, type CloudController } from './cloud';
import { HistoryPanel } from './history';

export function BackupDialog({ nodes, initial, cloud, startCloud, startHistory, close, flush, restored }: {
  nodes: DocumentNode[];
  initial?: DocumentNode;
  cloud: CloudController;
  startCloud?: boolean;
  startHistory?: boolean;
  close(): void;
  flush(): Promise<void>;
  restored(nodes: DocumentNode[]): void;
}) {
  const [tab, setTab] = useState<'save' | 'cloud' | 'load' | 'history'>(
    startHistory ? 'history' : startCloud ? 'cloud' : !nodes.length ? 'load' : 'save');
  const loading = tab === 'load' || tab === 'history';
  const [file, setFile] = useState<File>();
  const [catalog, setCatalog] = useState<DocumentNode[]>([]);
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<DocumentNode>();
  const [chosen, setChosen] = useState<{ version: CloudVersion; destination: Destination }>();
  const destination = cloud.config?.target;
  const version = chosen?.destination === destination ? chosen?.version : undefined;
  const [target, setTarget] = useState((startHistory ? initial?.parentId : initial?.id) ?? '');
  const matches = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    return treeRows(catalog).filter(({ node }) => node.title.toLocaleLowerCase().includes(term) || node.uuid.includes(term));
  }, [catalog, query]);
  const top = useMemo(() => nodes.filter(n => !n.parentId).map(n => n.id), [nodes]);
  function initialRoots(remote: boolean) {
    if (remote && cloud.config) return cloud.config.roots ? new Set(cloud.config.roots) : null;
    return initial ? new Set([initial.id]) : null;
  }
  const [roots, setRoots] = useState(() => initialRoots(!!startCloud));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const rows = useMemo(() => treeRows(nodes), [nodes]);
  const included = useMemo(() => new Set(selectedTree(nodes, roots).map(n => n.id)), [nodes, roots]);
  // Only the whole-tree option also selects future top-level documents.
  const all = roots === null && !!nodes.length;
  const locked = busy || (tab === 'cloud' && cloud.busy);
  const canRestore = tab === 'history' ? !!version : !!file && (!query.trim() || !!source);
  const restoreLabel = version || (file && source) ? t('backup.single')
    : t('common.restore') + (file ? ' (' + catalog.length + ')' : '');

  function switchTab(next: typeof tab) {
    if (tab === next) return;
    setTab(next);
    setFile(undefined);
    setChosen(undefined);
    setTarget((next === 'history' ? initial?.parentId : initial?.id) ?? '');
    setError('');
    setRoots(initialRoots(next === 'cloud'));
  }

  async function inspect(value?: File) {
    setFile(undefined);
    setQuery('');
    setSource(undefined);
    setError('');
    if (!value) return;
    setBusy(true);
    try {
      setCatalog(await backupCatalog(value.stream()));
      setFile(value);
    } catch { setError(t('backup.invalid')); }
    finally { setBusy(false); }
  }

  async function run() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await flush();
      if (tab === 'history' && destination && version) {
        restored(await restoreCloudVersion(destination, version, target || null));
      } else if (tab === 'load' && file && (source || !query.trim())) {
        restored(await restoreBackup(file, target || null, source));
      } else if (!loading) {
        const blob = await createBackup(roots);
        saveFile({ blob, filename: 'DocNative-' + new Date().toISOString().slice(0, 19).replace(/:/g, '-') + '.docnative.gz' });
        close();
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('state.retry'));
    } finally { setBusy(false); }
  }

  const list = <div className="backup-list">
    {loading ? <label><input type="radio" name="destination" checked={!target} onChange={() => setTarget('')} />{t('move.top')}</label>
      : <label><input type="checkbox" checked={all} onChange={() => setRoots(all ? new Set() : null)} />{t('backup.all')}</label>}
    {rows.map(({ node, depth }) => {
      const inherited = !!node.parentId && included.has(node.parentId);
      return <label key={node.id} style={{ paddingInlineStart: 8 + 16 * (depth + 1) }}>
        {loading ? <input type="radio" name="destination" checked={target === node.id} onChange={() => setTarget(node.id)} />
          : <input type="checkbox" disabled={inherited} checked={included.has(node.id)} onChange={() => {
            const next = new Set(roots ?? top);
            if (next.has(node.id)) next.delete(node.id); else next.add(node.id);
            setRoots(next);
          }} />}
        <DocumentIcon doc={node} size={14} /><span>{splitTitleIcon(node.title).text}</span>
      </label>;
    })}
  </div>;

  return <Dialog title={t('backup.title')} close={() => { if (!locked) close(); }}>
    <fieldset className="file-fields backup-fields" disabled={locked}>
      <div className="segmented">
        <button type="button" aria-pressed={tab === 'save'} onClick={() => switchTab('save')}>
          <Download size={14} />{t('backup.save')}</button>
        <button type="button" aria-pressed={tab === 'cloud'} onClick={() => switchTab('cloud')}>
          <CloudUpload size={14} />{t('cloud.tab')}</button>
        <button type="button" aria-pressed={tab === 'load'} onClick={() => switchTab('load')}>
          <Upload size={14} />{t('backup.load')}</button>
        <button type="button" aria-pressed={tab === 'history'} onClick={() => switchTab('history')}>
          <History size={14} />{t('history.title')}</button>
      </div>
      {tab === 'cloud' ? <CloudPanel cloud={cloud} close={close} count={included.size}
        selection={roots ? [...roots].filter(id => included.has(id)) : null}>{list}</CloudPanel> : <>
        <div className={loading ? 'cloud-fields restore-fields' : undefined}>
          {tab === 'load' && <>
            <label className="dn-field">{t('backup.file')}
              <input type="file" accept=".gz" onChange={event => void inspect(event.target.files?.[0])} />
            </label>
            {file && <>
              <label className="dn-field">{t('backup.source')}
                <input type="search" value={query} placeholder={t('history.search')}
                  onChange={event => { setQuery(event.target.value); setSource(undefined); }} />
              </label>
              <div className="backup-list">
                {!query.trim() && <label><input type="radio" name="source" checked={!source} onChange={() => setSource(undefined)} />
                  {t('backup.all')} ({catalog.length})</label>}
                {matches.map(({ node, depth }) => <label key={node.id} style={{ paddingInlineStart: 8 + 16 * depth }}>
                  <input type="radio" name="source" checked={source === node} onChange={() => setSource(node)} />
                  <DocumentIcon doc={node} size={14} /><span title={node.uuid}>{splitTitleIcon(node.title).text}</span>
                </label>)}
                {!matches.length && <p className="backup-hint">{t('search.empty')}</p>}
              </div>
            </>}
          </>}
          {tab === 'history' && (destination && !cloud.needsPassword
            ? <HistoryPanel target={destination} initial={initial} selected={version}
              choose={item => { setError(''); setChosen(item ? { version: item, destination } : undefined); }} />
            : <>
              <p className="backup-hint">{t(destination ? 'cloud.secret' : 'history.connect')}</p>
              <button className="dn-button" type="button" onClick={() => switchTab('cloud')}>{t('cloud.title')}</button>
            </>)}
          {(!loading || file || version) && <>
            <p className="backup-hint">{t(loading ? 'backup.destination' : 'backup.scope')}</p>
            {list}
          </>}
        </div>
        {error && <p className="field-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="dn-button" onClick={close}>{t('common.cancel')}</button>
          <button type="button" className="dn-button primary"
            disabled={loading ? !canRestore : !included.size} onClick={() => void run()}>
            {busy && <LoaderCircle className="spinning" size={14} />}
            {loading ? restoreLabel : t('backup.save') + ' (' + included.size + ')'}
          </button>
        </div>
      </>}
    </fieldset>
  </Dialog>;
}
