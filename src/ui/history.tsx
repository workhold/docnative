import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, LoaderCircle, RefreshCw } from 'lucide-react';
import { BackupError } from '../backup';
import type { Destination } from '../cloud';
import { cloudCatalog, HistoryError, listBackups, type CloudVersion } from '../history';
import { languageTag, t } from '../i18n';
import type { DocumentNode } from '../model';
import { backupTime } from '../webdav';
import { DocumentIcon } from './tree';

const pageSize = 12;

export function HistoryPanel({ target, initial, selected, choose }: {
  target: Destination;
  initial?: DocumentNode;
  selected?: CloudVersion;
  choose(version?: CloudVersion): void;
}) {
  const [doc, setDoc] = useState(initial);
  const [query, setQuery] = useState('');
  const [versions, setVersions] = useState<CloudVersion[]>([]);
  const [progress, setProgress] = useState({ count: 0, total: 0, skipped: 0 });
  const [pending, setPending] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const more = useRef<() => void>(undefined);
  const dates = new Intl.DateTimeFormat(languageTag(), { dateStyle: 'medium', timeStyle: 'medium' });

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    let files: string[] | undefined;
    let count = 0;
    let skipped = 0;
    setVersions([]);
    setProgress({ count, total: 0, skipped });
    setError('');
    async function page() {
      setPending(true);
      try {
        files ??= await listBackups(target, signal);
        const total = files.length;
        const end = Math.min(total, count + pageSize);
        while (count < end && !signal.aborted) {
          const filename = files[count++];
          try {
            const nodes = await cloudCatalog(target, filename, signal);
            if (!signal.aborted) setVersions(prev => prev.concat(nodes.map(node => ({ filename, node }))));
          } catch (cause) {
            if (!(cause instanceof BackupError && cause.code === 'backup.invalid')) throw cause;
            skipped++;
          }
          if (!signal.aborted) setProgress({ count, total, skipped });
        }
      } catch (cause) {
        if (!signal.aborted) setError(t(cause instanceof HistoryError ? cause.code : 'history.failed'));
      } finally { if (!signal.aborted) setPending(false); }
    }
    more.current = () => void page();
    void page();
    return () => controller.abort();
  }, [target, refresh]);

  const results = useMemo(() => {
    if (doc) return versions.filter(item => item.node.uuid === doc.uuid);
    const term = query.trim().toLocaleLowerCase();
    const seen = new Set<string>();
    return versions.filter(({ node }) => {
      if (seen.has(node.uuid) || !(node.title.toLocaleLowerCase().includes(term) || node.uuid.includes(term))) return false;
      seen.add(node.uuid);
      return true;
    });
  }, [versions, query, doc]);

  return <>
    {doc ? <div className="history-heading">
      <button type="button" className="dn-button" onClick={() => { setDoc(undefined); choose(); }}>
        <ChevronLeft size={14} />{t('resources.all')}
      </button>
      <DocumentIcon doc={doc} /><strong title={doc.uuid}>{doc.title}</strong>
    </div> : <label className="dn-field">{t('history.search')}
      <input type="search" value={query} onChange={event => setQuery(event.target.value)} />
    </label>}
    {!!results.length && <div className="backup-list history-results">
      {results.map(item => {
        const { filename, node } = item;
        return doc ? <label key={filename + node.id}>
          <input type="radio" name="version" checked={selected === item} onChange={() => choose(item)} />
          <span>{dates.format(backupTime(filename))}<small>{node.title}</small></span>
        </label> : <button type="button" key={node.uuid} onClick={() => setDoc(node)}>
          <DocumentIcon doc={node} size={15} />
          <span>{node.title}<small>{dates.format(backupTime(filename))} · {node.uuid.slice(0, 8)}</small></span>
          <ChevronRight size={14} />
        </button>;
      })}
    </div>}
    {!results.length && !pending && !error && <p className="backup-hint">{t('history.empty')}</p>}
    <div className="history-status">
      {pending && <LoaderCircle className="spinning" size={14} />}
      <span role="status">{pending && !progress.total ? t('search.busy') : t('history.progress', progress)}</span>
      {!pending && !error && progress.count < progress.total &&
        <button type="button" className="dn-button" onClick={more.current}>{t('history.older')}</button>}
      <button type="button" className="icon-button" disabled={pending} aria-label={t('history.refresh')}
        title={t('history.refresh')} onClick={() => { choose(); setRefresh(n => n + 1); }}><RefreshCw size={14} /></button>
    </div>
    {!!progress.skipped && <p className="field-error">{t('history.skipped', { count: progress.skipped })}</p>}
    {error && <p className="field-error" role="alert">{error}</p>}
  </>;
}
