import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarClock, ChevronDown, CloudUpload, FolderOpen, LoaderCircle } from 'lucide-react';
import {
  cloudAction, davPresets, hasPassword, loadCloud, prepareDav, releaseFolder,
  type BackupPlan, type CloudAction, type Folder, type Provider, type Schedule,
} from '../cloud';
import { languageTag, t, useLocale } from '../i18n';
import { Dropdown } from './dropdown';

export function useCloudBackup(flush: () => Promise<void>, notify: (message: string) => void) {
  const config = useLiveQuery(loadCloud, [], null);
  const pending = useRef<Promise<unknown> | null>(null);
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (action: CloudAction, plan?: BackupPlan) => {
    if (pending.current) {
      if (action === 'scheduled') return;
      throw Error(t('cloud.busy'));
    }
    setBusy(true);
    const task = cloudAction(action, flush, plan);
    pending.current = task;
    try {
      const result = await task;
      const sessionOnly = plan?.target && plan.target.provider !== 'folder' && 'session' in plan.target.credential;
      if (sessionOnly && window.docnative) notify([result, t('cloud.session')].filter(Boolean).join(' '));
      else if (result && action !== 'scheduled') notify(result);
    } finally {
      pending.current = null;
      setBusy(false);
    }
  }, [flush, notify]);

  // A second browser tab must not consume a scheduled run when only the
  // original tab holds the session password.
  const target = config?.target;
  const needsPassword = !!target && target.provider !== 'folder' && !hasPassword(target.credential);
  const next = needsPassword ? undefined : config?.next;
  useEffect(() => {
    if (!next) return;
    function check() {
      if (next && next <= Date.now()) {
        void run('scheduled').catch(error => notify(error instanceof Error ? error.message : t('cloud.failed')));
      }
    }
    check();
    const timer = window.setInterval(check, 30_000);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [next, run, notify]);
  return { config, run, busy, pending, needsPassword };
}

export type CloudController = ReturnType<typeof useCloudBackup>;

export function CloudButton({ cloud, settings, report }: {
  cloud: CloudController; settings(): void; report(error: unknown): void;
}) {
  useLocale();
  const { config, busy, run, needsPassword } = cloud;
  const setup = !config || needsPassword;
  const title = busy ? t('cloud.busy') : setup ? t('cloud.title') : t('cloud.now');
  return <div className="cloud-button">
    <button type="button" className="icon-button" title={title} aria-label={title} disabled={busy}
      onClick={() => {
        if (setup) settings();
        else void run('now').catch(report);
      }}>
      {busy ? <LoaderCircle className="spinning" size={16} /> : <CloudUpload size={17} />}
    </button>
    {config && <button type="button" className="icon-button cloud-options" aria-haspopup="dialog" disabled={busy}
      title={t('cloud.title')} aria-label={t('cloud.title')} data-error={!!config.failure || needsPassword} onClick={settings}>
      <ChevronDown size={13} />
    </button>}
  </div>;
}

const defaults: Schedule = { frequency: 'off', time: '20:00', weekday: 1 };

export function CloudPanel({ cloud, selection, count, children, close }: {
  cloud: CloudController;
  selection: string[] | null;
  count: number;
  children: ReactNode;
  close(): void;
}) {
  useLocale();
  const { config, run, busy } = cloud;
  const saved = config?.target;
  const dav = saved?.provider === 'folder' ? undefined : saved;
  const [folder, setFolder] = useState<Folder | undefined>(saved?.provider === 'folder' ? saved.folder : undefined);
  const [provider, setProvider] = useState<Provider>(saved?.provider ?? 'folder');
  const [endpoint, setEndpoint] = useState(dav?.endpoint ?? '');
  const [username, setUsername] = useState(dav?.username ?? '');
  const [password, setPassword] = useState('');
  const [schedule, setSchedule] = useState(config?.schedule ?? defaults);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [changed, setChanged] = useState(!config);
  useEffect(() => {
    if (!folder || !('id' in folder)) return;
    return () => {
      // Discard a picker grant when the user cancels or chooses a different directory.
      void loadCloud().then(current => {
        const kept = current?.target.provider === 'folder' && current.target.folder;
        if (!kept || !('id' in kept) || kept.id !== folder.id) return releaseFolder(folder);
      }).catch(() => {});
    };
  }, [folder]);
  const canPick = Boolean(window.docnative || window.showDirectoryPicker);
  const reuse = dav && provider === dav.provider && endpoint === dav.endpoint && username === dav.username && hasPassword(dav.credential);
  const weekday = new Intl.DateTimeFormat(languageTag(), { weekday: 'long' });
  const dates = new Intl.DateTimeFormat(languageTag(), { dateStyle: 'short', timeStyle: 'short' });
  const options = [
    { value: 'folder', label: t('cloud.foldername') },
    { value: 'jianguo', label: t('cloud.jianguo') + ' · WebDAV' },
    { value: 'pan123', label: t('cloud.pan123') + ' · WebDAV' },
    { value: 'koofr', label: 'Koofr · WebDAV' },
    { value: 'webdav', label: t('cloud.custom') },
  ] as const;

  function changeProvider(value: Provider) {
    setProvider(value);
    const previous = dav?.provider === value ? dav : undefined;
    setEndpoint(previous?.endpoint ?? (value === 'folder' ? '' : davPresets[value]));
    setUsername(previous?.username ?? '');
    setPassword('');
    setChanged(true);
    setError('');
  }
  async function choose() {
    try {
      const result = window.docnative ? await window.docnative.chooseFolder()
        : await window.showDirectoryPicker?.({ mode: 'readwrite' });
      if (result) { setFolder(result); setChanged(true); setError(''); }
    } catch (cause) {
      if (!(cause instanceof DOMException && cause.name === 'AbortError')) setError(t('cloud.folder'));
    }
  }
  async function submit(action: 'save' | 'now' | 'forget') {
    if (busy || saving) return;
    setSaving(true);
    setError('');
    try {
      if (action === 'forget' || (!changed && action === 'now')) await run(action);
      else {
        let target;
        if (provider === 'folder') {
          if (!folder) throw Error(t('cloud.folder'));
          target = { provider, folder };
        } else target = await prepareDav(provider, { username, endpoint }, password, saved);
        await run(action, { target, schedule, roots: selection });
      }
      close();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t('cloud.failed'));
    } finally { setSaving(false); }
  }

  const timed = schedule.frequency === 'daily' || schedule.frequency === 'weekly';
  // An empty library can still connect a drive to recover documents.
  const invalid = (!count && (selection !== null || schedule.frequency !== 'off')) || (timed && !schedule.time) ||
    (provider === 'folder' ? !folder : !endpoint.trim() || !username.trim() || !(password || reuse));
  return <fieldset className="file-fields cloud-panel" disabled={busy || saving}
    onChange={() => { setChanged(true); setError(''); }}>
    <div className="cloud-fields">
      <Dropdown<Provider> label={t('cloud.destination')} options={[...options]} value={provider} change={changeProvider} />
      {provider === 'folder' ? <>
        <button type="button" className="dn-button cloud-folder" disabled={!canPick} onClick={() => void choose()}>
          <FolderOpen size={16} /><span>{folder?.name ?? t('cloud.choose')}</span>
        </button>
        <p className="backup-hint">{t(canPick ? 'cloud.drives' : 'cloud.unsupported')}</p>
      </> : <>
        <label className="dn-field">{t('cloud.url')}
          <input type="url" value={endpoint} placeholder="https://…" onChange={e => {
            setEndpoint(e.target.value); setPassword('');
            if (provider !== 'webdav' && !e.target.value.startsWith(davPresets[provider])) setProvider('webdav');
          }} />
        </label>
        <div className="dn-model-fields">
          <label className="dn-field">{t('cloud.username')}
            <input autoComplete="off" value={username} maxLength={512} onChange={e => { setUsername(e.target.value); setPassword(''); }} />
          </label>
          <label className="dn-field">{t('cloud.password')}
            <input type="password" autoComplete="new-password" maxLength={4096} placeholder={reuse ? '••••••••' : ''}
              value={password} onChange={e => setPassword(e.target.value)} />
          </label>
        </div>
        {(!window.docnative || (dav && 'session' in dav.credential)) && <p className="backup-hint">{t('cloud.session')}</p>}
        {dav && !hasPassword(dav.credential) && !password && <p className="field-error">{t('cloud.secret')}</p>}
      </>}
      <details className="cloud-scope">
        <summary>{selection ? t('cloud.selected', { count }) : t('backup.all')}</summary>
        <p className="backup-hint">{t('backup.scope')}</p>
        {children}
      </details>
      <div className="cloud-schedule">
        <Dropdown<Schedule['frequency']> label={t('cloud.schedule')} value={schedule.frequency}
          options={(['off', 'hourly', 'daily', 'weekly'] as const).map(value => ({ value, label: t(`cloud.${value}`) }))}
          change={frequency => { setSchedule({ ...schedule, frequency }); setChanged(true); }} />
        {schedule.frequency === 'weekly' && <Dropdown label={t('cloud.weekday')} value={String(schedule.weekday)}
          options={[1, 2, 3, 4, 5, 6, 0].map(day => ({ value: String(day), label: weekday.format(new Date(2023, 0, 1 + day)) }))}
          change={day => { setSchedule({ ...schedule, weekday: Number(day) }); setChanged(true); }} />}
        {timed && <label className="dn-field">{t('cloud.time')}
          <input type="time" value={schedule.time} onChange={e => setSchedule({ ...schedule, time: e.target.value })} />
        </label>}
      </div>
      {schedule.frequency !== 'off' && <p className="backup-hint">{t('cloud.catchup')}</p>}
      <p className="backup-hint">{t('cloud.notice')}</p>
      {config && (config.last || config.next) && <div className="cloud-status">
        <CalendarClock size={15} />
        <div>
          {config.last && <div>{t(saved?.provider === 'folder' ? 'cloud.lastwrite' : 'cloud.lastupload', { date: dates.format(config.last) })}</div>}
          {config.next && !changed && <div>{t('cloud.next', { date: dates.format(config.next) })}</div>}
        </div>
      </div>}
    </div>
    {(error || config?.failure) && <p className="field-error" role="alert">{error || (config?.failure && t(config.failure))}</p>}
    <div className="dialog-actions">
      {config && <button type="button" className="dn-button danger" onClick={() => void submit('forget')}>{t('cloud.forget')}</button>}
      <button type="button" className="dn-button" disabled={invalid || !changed} onClick={() => void submit('save')}>{t('settings.save')}</button>
      <button type="button" className="dn-button primary" disabled={invalid || !count} onClick={() => void submit('now')}>
        {busy || saving ? <LoaderCircle className="spinning" size={15} /> : <CloudUpload size={15} />}
        {t(changed ? 'cloud.savenow' : 'cloud.now')}
      </button>
    </div>
  </fieldset>;
}
