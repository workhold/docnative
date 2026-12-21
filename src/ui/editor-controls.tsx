import { t, useLocale } from '../i18n';
import { ChevronDown, ChevronUp, Download, Play, Search, X } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { EditorDownload, EditorFindSession, EditorPort } from '../model';

export function saveFile(file: { blob: Blob; filename: string }) {
  const url = URL.createObjectURL(file.blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function EditorControls({ port, updatedAt, onError }: { port: EditorPort; updatedAt: number; onError(error: unknown): void }) {
  useLocale();
  const [open, setOpen] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [matchCase, setMatchCase] = useState(false);
  const [current, setCurrent] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [matched, setMatched] = useState<EditorFindSession | null>(null);
  const [replacing, setReplacing] = useState(false);
  const findInput = useRef<HTMLInputElement>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  const searchText = port.searchText;

  useEffect(() => {
    if (!searchText) return;
    function shortcut(event: KeyboardEvent) {
      if (!event.isComposing && (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'f' &&
          !document.querySelector('dialog[open]')) {
        event.preventDefault();
        event.stopPropagation();
        setOpen(true);
        findInput.current?.focus();
        findInput.current?.select();
      }
    }
    window.addEventListener('keydown', shortcut, true);
    return () => window.removeEventListener('keydown', shortcut, true);
  }, [searchText]);

  useEffect(() => {
    setMatched(null);
    setCurrent(0);
    if (!open || !query || !searchText) return;
    let cancelled = false;
    let active: EditorFindSession | null = null;
    void Promise.resolve().then(() => searchText(query, matchCase)).then(result => {
      if (cancelled) result?.dispose?.();
      else { active = result; setMatched(result); }
    }).catch(error => { if (!cancelled) onError(error); });
    return () => { cancelled = true; active?.dispose?.(); };
  }, [open, query, matchCase, refresh, updatedAt, searchText, onError]);

  useEffect(() => {
    function dismiss(event: PointerEvent) {
      if (menu.current && !menu.current.contains(event.target as Node)) menu.current.open = false;
    }
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, []);

  async function download(option: EditorDownload) {
    menu.current?.removeAttribute('open');
    setDownloading(true);
    try {
      const result = await option.run();
      saveFile(result);
      if (result.warnings?.length) onError(new Error(result.warnings[0].message));
    } catch (error) { onError(error); }
    finally { setDownloading(false); }
  }
  function step(direction: 1 | -1) {
    try {
      if (!matched?.total) return;
      const restoreFocus = document.activeElement === findInput.current;
      setCurrent(matched.step(direction));
      if (restoreFocus) findInput.current?.focus({ preventScroll: true });
    }
    catch (error) { onError(error); }
  }
  async function replace(all: boolean) {
    if (!matched?.total || replacing) return;
    setReplacing(true);
    try {
      const changed = all ? await matched.replaceAll(replacement) : await matched.replace(replacement);
      if (!changed) onError(new Error(t('search.stale')));
      setRefresh(value => value + 1);
    } catch (error) { onError(error); }
    finally { setReplacing(false); }
  }
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); step(1); }

  return <>
    {searchText && <button className="icon-button" type="button" aria-label={t('search.find')} title={t('search.find')}
      aria-expanded={open} onClick={() => setOpen(value => !value)}><Search size={16} /></button>}
    {port.downloads?.length ? <details className="dn-format-menu dn-editor-download" ref={menu}>
      <summary className="dn-format-trigger" aria-label={t('doc.download')} title={t('doc.download')}><Download size={16} /></summary>
      <div className="dn-format-panel">{port.downloads.map(option =>
        <button type="button" key={option.label} disabled={downloading} onClick={() => void download(option)}>{option.label}</button>,
      )}</div>
    </details> : null}
    {port.present && <button className="icon-button" type="button" aria-label={t('editor.present')} title={t('editor.present')}
      onClick={port.present}><Play size={16} /></button>}
    {open && <form className="dn-document-find" onSubmit={submit} onKeyDown={event => {
      if (event.key === 'Escape') { event.stopPropagation(); setOpen(false); }
    }}>
      <div>
        <input autoFocus ref={findInput} value={query} aria-label={t('doc.findquery')} placeholder={t('doc.find')} onKeyDown={event => {
          if (event.key === 'Enter' && event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            step(-1);
          }
        }}
          onChange={event => setQuery(event.target.value)} />
        <span aria-live="polite">{query && (current ? `${current} / ${matched?.total}` : t('search.match', { count: matched?.total ?? 0 }))}</span>
        <button type="button" className="icon-button" aria-label={t('doc.findprevious')} title={t('doc.findprevious') + ' (Shift + Enter)'} disabled={!matched?.total}
          onClick={() => step(-1)}><ChevronUp size={15} /></button>
        <button type="submit" className="icon-button" aria-label={t('doc.findnext')} disabled={!matched?.total} title={t('doc.findnext') + ' (Enter)'}><ChevronDown size={15} /></button>
        <button type="button" className="icon-button" aria-label={t('search.close')} onClick={() => setOpen(false)}><X size={15} /></button>
      </div>
      <div>
        <input value={replacement} aria-label={t('doc.replacewith')} placeholder={t('doc.replacewith')} onChange={event => setReplacement(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); void replace(false); }
          }} />
        <button className="dn-button" type="button" disabled={!matched?.total || replacing} onClick={() => void replace(false)}>{t('doc.replace')}</button>
        <button className="dn-button" type="button" disabled={!matched?.total || replacing} onClick={() => void replace(true)}>{t('doc.replaceall')}</button>
      </div>
      <label><input type="checkbox" checked={matchCase} onChange={event => setMatchCase(event.target.checked)} />{t('search.case')}</label>
    </form>}
  </>;
}
