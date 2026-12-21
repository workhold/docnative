import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Image, LoaderCircle, X } from 'lucide-react';
import { t, useLocale, localeNames, setLocale } from '../i18n';
import { db } from '../db';
import { usesRemote, usesOcr, type AssetRecord, type ImageSettings, type RemoteSettings } from '../model';
import { modelEndpoint } from '../recognition';
import { recognitionKey } from '../search';
import { forgetSessionKey, keyExpired, protectKey, remoteVision, testImage, validateRemote } from '../remote-vision';
import { Dialog } from './dialogs';
import { Dropdown } from './dropdown';

const locales = Object.entries(localeNames).map(([value, label]) => ({ value, label }));
const blank: RemoteSettings = { protocol: 'openai', endpoint: '', model: '' };

export function SettingsDialog({ initial, status, close }: {
  initial: ImageSettings;
  status: { pending: number; failed: AssetRecord[] };
  close(): void;
}) {
  const locale = useLocale();
  const [settings, setSettings] = useState(initial);
  const [remote, setRemote] = useState(initial.remote ?? blank);
  const [password, setPassword] = useState('');
  const [consent, setConsent] = useState(usesRemote(initial.provider));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [test, setTest] = useState<'idle' | 'testing' | 'ok'>('idle');
  const controller = useRef<AbortController | null>(null);
  const isRemote = usesRemote(settings.provider);
  const secret = password.trim();
  const saved = remote.credential;
  const expired = keyExpired(saved);
  const changed = (isRemote && !!secret) || saved !== initial.remote?.credential;
  const needsKey = expired && !secret;
  const providerOptions = [
    { value: 'ocr', label: t('settings.ocr') },
    { value: 'vision', label: t('settings.model') },
    { value: 'remote', label: t('remote.vision') },
    { value: 'both', label: t('settings.both') },
    { value: 'remote-both', label: t('remote.both') },
  ] as const;

  useEffect(() => () => controller.current?.abort(), []);
  function resetTest() {
    controller.current?.abort();
    setTest('idle');
    setError('');
  }
  function update(patch: Partial<ImageSettings>) {
    resetTest();
    if (patch.provider && !usesRemote(patch.provider)) setConsent(false);
    setSettings(previous => ({ ...previous, ...patch }));
  }
  function changeTarget(patch: Partial<RemoteSettings>) {
    resetTest();
    if ('model' in patch) setConsent(false);
    if ('endpoint' in patch || 'protocol' in patch) {
      setConsent(false);
      setPassword('');
      patch = { ...patch, credential: undefined };
    }
    setRemote(previous => ({ ...previous, ...patch }));
  }
  function validatedModel() {
    const model = { ...remote, endpoint: remote.endpoint.trim(), model: remote.model.trim() };
    validateRemote(model, !!(secret || saved));
    if (needsKey) throw Error(t('remote.secret'));
    return model;
  }
  async function checkConnection() {
    resetTest();
    const task = new AbortController();
    controller.current = task;
    setTest('testing');
    try {
      await remoteVision(validatedModel(), testImage(), AbortSignal.any([task.signal, AbortSignal.timeout(45000)]), secret);
      if (!task.signal.aborted) setTest('ok');
    } catch (reason) {
      if (task.signal.aborted) return;
      setTest('idle');
      setError(reason instanceof Error && reason.name === 'Error' ? reason.message : t('remote.network'));
    }
  }

  async function retry() {
    await db.transaction('rw', db.assets, async () => {
      for (const asset of status.failed) {
        const latest = await db.assets.get(asset.id);
        if (latest?.recognition?.error && latest.recognition.key === recognitionKey(initial)) {
          await db.assets.update(asset.id, { recognition: undefined });
        }
      }
    });
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    resetTest();
    setBusy(true);
    try {
      const next = { ...settings };
      if (isRemote) {
        next.remote = validatedModel();
        if (!consent) throw Error(t('remote.confirm'));
        if (secret) next.remote.credential = await protectKey(next.remote, secret);
      } else if (settings.provider !== 'ocr') {
        next.endpoint = modelEndpoint(settings.endpoint);
        next.model = settings.model.trim();
        if (!next.model || /(?:[-:]cloud)(?:$|[:/])/i.test(next.model)) throw Error(t('error.model'));
      }
      if (!isRemote && next.remote && !saved) {
        next.remote = { ...next.remote, credential: undefined };
      }
      await db.transaction('rw', db.assets, db.settings, async () => {
        await db.settings.put({ id: 'images', value: next });
        if (isRemote && changed && recognitionKey(next) === recognitionKey(initial)) await retry();
      });
      if (changed) forgetSessionKey(initial.remote?.credential);
      close();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('state.retry'));
      setBusy(false);
    }
  }

  return <Dialog title={t('common.settings')} close={() => { if (!busy) close(); }}>
    <form className="dn-settings" onSubmit={submit}>
      <div className="dn-settings-fields">
        <Dropdown label={t('common.language')} options={locales} value={locale} change={setLocale} />
        <p className="dialog-location"><Image size={16} />{t('settings.recognition')}</p>
        <Dropdown label={t('settings.provider')} options={[...providerOptions]} value={settings.provider}
          change={provider => update({ provider })} />
        {usesOcr(settings.provider) && <Dropdown label={t('settings.languages')} value={settings.languages}
          options={[{ value: 'chi_sim+eng', label: t('settings.bilingual') }, { value: 'eng', label: t('settings.english') }]}
          change={languages => update({ languages })} />}
        {isRemote ? <>
          <div className="dn-model-fields">
            <Dropdown label={t('remote.protocol')} value={remote.protocol} change={protocol => changeTarget({ protocol })}
              options={[{ value: 'openai', label: t('remote.compatible') }, { value: 'ollama', label: 'Ollama' }]} />
            <label className="dn-field">{t('remote.model')}
              <input value={remote.model} autoComplete="off" spellCheck={false} maxLength={512} required
                placeholder={remote.protocol === 'openai' ? 'gpt-4o-mini' : 'llava'} onChange={e => changeTarget({ model: e.target.value })} />
            </label>
          </div>
          <label className="dn-field">{t('remote.url')}
            <input value={remote.endpoint} type="url" autoComplete="off" spellCheck={false} required
              placeholder={remote.protocol === 'openai' ? 'https://api.example.com/v1' : 'https://ollama.example.com'}
              onChange={e => changeTarget({ endpoint: e.target.value })} />
          </label>
          <div className="dn-field">
            <label htmlFor="vision-token">{t('remote.key')}</label>
            <div className="dn-key-field">
              <input id="vision-token" type="password" value={password} maxLength={8192}
                spellCheck={false} autoComplete="new-password" placeholder={saved && !expired ? t('remote.saved') : ''}
                onChange={e => { resetTest(); setPassword(e.target.value); }} />
              {(saved || password) && <button className="icon-button" type="button" title={t('remote.clear')} aria-label={t('remote.clear')}
                onClick={() => { changeTarget({ credential: undefined }); setPassword(''); }}><X size={15} /></button>}
            </div>
            {needsKey && <span className="field-error">{t('remote.secret')}</span>}
            {(!window.docnative || saved?.storage === 'session') && <span className="dn-muted">{t('remote.session')}</span>}
          </div>
          <label className="dn-remote-consent">
            <input type="checkbox" checked={consent} onChange={e => { setConsent(e.target.checked); setError(''); }} />
            <span>{t('remote.notice')}{/^http:\/\//i.test(remote.endpoint.trim()) && ' ' + t('remote.http')}</span>
          </label>
        </> : settings.provider !== 'ocr' && <>
          <label className="dn-field">{t('settings.endpoint')}<input value={settings.endpoint} onChange={e => update({ endpoint: e.target.value })} required /></label>
          <label className="dn-field">{t('settings.name')}<input value={settings.model} placeholder={t('settings.hint')} onChange={e => update({ model: e.target.value })} required /></label>
        </>}
        {status.pending > 0 && <p className="dn-muted" role="status">{t('settings.pending', { count: status.pending })}</p>}
        {status.failed.length > 0 && settings.provider === initial.provider && <div className="recognition-error">
          <p className="field-error">{t('settings.failed', { count: status.failed.length })} · {status.failed[0].recognition?.error}</p>
          <button className="dn-button" type="button" disabled={busy || changed || (isRemote && (!consent || expired))}
            onClick={() => void retry().catch(() => setError(t('state.retry')))}>{t('settings.retry')}</button></div>}
      </div>
      {error ? <p className="field-error" role="alert">{error}</p>
        : isRemote && <p className="dn-muted" role="status">{test === 'ok' ? t('remote.ok') : t('remote.testhint')}</p>}
      <div className="dialog-actions">
        {isRemote && <button type="button" className="dn-button dn-test-vision" disabled={busy || needsKey || test === 'testing'}
          onClick={() => void checkConnection()}>{test === 'testing' && <LoaderCircle size={14} className="spinning" />}{t('remote.test')}</button>}
        <button type="button" className="dn-button" disabled={busy} onClick={close}>{t('common.cancel')}</button>
        <button type="submit" className="dn-button primary" disabled={busy || (isRemote && (!consent || needsKey))}>{t('settings.save')}</button>
      </div>
    </form>
  </Dialog>;
}
