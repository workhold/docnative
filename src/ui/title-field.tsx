import { useState, type Ref } from 'react';
import { SmilePlus } from 'lucide-react';
import { t } from '../i18n';
import { splitTitleIcon, titleIcon } from '../title';

const icons = ['📄','📝','📚','📋','📊','📈','🎯','💡','🚀','🧭','🗂️','🗓️',
  '✅','⭐','🔖','📌','🧩','🎨','🛠️','💻','🔬','🌱','💬','🤝'];

export function TitleField({ value, onChange, inputRef, placeholder }: {
  value: string;
  onChange(value: string): void;
  inputRef?: Ref<HTMLInputElement>;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState('');
  const { icon, text } = splitTitleIcon(value, true);
  const emoji = titleIcon(custom.trim());
  function choose(next: string | null) {
    onChange((next ? next + ' ' : '') + text);
    setCustom('');
    setOpen(false);
  }
  return <div className="dn-field" onKeyDown={event => {
    if (open && event.key === 'Escape') { event.preventDefault(); setOpen(false); }
  }}>
    <label htmlFor="dn-title">{t('common.name')}</label>
    <div className="dn-title-row">
      <button type="button" className="dn-button" title={t('titleicon.choose')} aria-label={t('titleicon.choose')}
        aria-expanded={open} onClick={() => setOpen(!open)}>{icon || <SmilePlus size={18} />}</button>
      <input id="dn-title" data-initial-focus ref={inputRef} value={text} placeholder={placeholder}
        onFocus={event => { if (!placeholder) event.target.select(); }}
        required={!placeholder || !!icon} pattern=".*\S.*" maxLength={160 - (icon ? icon.length + 1 : 0)}
        onChange={event => {
          const next = event.target.value;
          onChange(icon && !splitTitleIcon(next, true).icon ? icon + ' ' + next : next);
        }} />
    </div>
    {open && <>
      <div className="dn-title-icons">
        {icons.map(item => <button type="button" className="icon-button" key={item} aria-label={t('titleicon.choose') + ' · ' + item}
          aria-pressed={item === icon} onClick={() => choose(item)}>{item}</button>)}
      </div>
      <div className="dn-title-row">
        <input aria-label={t('titleicon.custom')} placeholder={t('titleicon.custom')} value={custom} maxLength={32}
          onChange={event => setCustom(event.target.value)} onKeyDown={event => {
            if (event.key === 'Enter') { event.preventDefault(); if (emoji) choose(emoji); }
          }} />
        <button type="button" className="dn-button" disabled={!emoji} onClick={() => choose(emoji)}>{t('titleicon.apply')}</button>
        {icon && <button type="button" className="dn-button" onClick={() => choose(null)}>{t('titleicon.remove')}</button>}
      </div>
    </>}
  </div>;
}
