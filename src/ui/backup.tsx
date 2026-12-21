import { useMemo, useState } from 'react';
import { CloudUpload, Download, Upload, LoaderCircle } from 'lucide-react';
import { createBackup, restoreBackup, selectedTree, treeRows } from '../backup';
import { t } from '../i18n';
import type { DocumentNode } from '../model';
import { Dialog } from './dialogs';
import { saveFile } from './editor-controls';
import { splitTitleIcon } from '../title';
import { DocumentIcon } from './tree';
import { CloudPanel, type CloudController } from './cloud';

export function BackupDialog({ nodes, initial, cloud, startCloud, close, flush, restored }: {
  nodes: DocumentNode[];
  initial?: DocumentNode;
  cloud: CloudController;
  startCloud?: boolean;
  close(): void;
  flush(): Promise<void>;
  restored(nodes: DocumentNode[]): void;
}) {
  const [tab, setTab] = useState<'save' | 'cloud' | 'load'>(startCloud ? 'cloud' : !nodes.length ? 'load' : 'save');
  const loading = tab === 'load';
  const [file, setFile] = useState<File>();
  const [target, setTarget] = useState(initial?.id ?? '');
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

  function switchTab(next: typeof tab) {
    if (tab === next) return;
    setTab(next);
    setFile(undefined);
    setError('');
    setRoots(initialRoots(next === 'cloud'));
  }

  async function run() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await flush();
      if (loading && file) {
        restored(await restoreBackup(file, target || null));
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
        <button type="button" aria-pressed={loading} onClick={() => switchTab('load')}>
          <Upload size={14} />{t('backup.load')}</button>
      </div>
      {tab === 'cloud' ? <CloudPanel cloud={cloud} close={close} count={included.size}
        selection={roots ? [...roots].filter(id => included.has(id)) : null}>{list}</CloudPanel> : <>
        {loading && <label className="dn-field">{t('backup.file')}
          <input type="file" accept=".gz" onChange={event => { setFile(event.target.files?.[0]); setError(''); }} />
        </label>}
        <p className="backup-hint">{t(loading ? 'backup.destination' : 'backup.scope')}</p>
        {list}
        {error && <p className="field-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="dn-button" onClick={close}>{t('common.cancel')}</button>
          <button type="button" className="dn-button primary" disabled={loading ? !file : !included.size} onClick={() => void run()}>
            {busy && <LoaderCircle className="spinning" size={14} />}
            {loading ? t('common.restore') : t('backup.save') + ' (' + included.size + ')'}
          </button>
        </div>
      </>}
    </fieldset>
  </Dialog>;
}
