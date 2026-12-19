import { useSyncExternalStore } from 'react';
import en from './locales/en.json';
import zh from './locales/zh.json';
import hant from './locales/zh-Hant.json';
import ja from './locales/ja.json';
import fr from './locales/fr.json';
import ko from './locales/ko.json';
import es from './locales/es.json';
import ru from './locales/ru.json';

export const localeNames = {
  en: 'English', zh: '简体中文', 'zh-Hant': '繁體中文', ja: '日本語',
  fr: 'Français', ko: '한국어', es: 'Español', ru: 'Русский',
};
export type Locale = keyof typeof localeNames;
export type MessageKey = keyof typeof en;
const catalogs: Record<Locale, typeof en> = { en, zh, 'zh-Hant': hant, ja, fr, ko, es, ru };
export function matchLocale(value?: string | null): Locale {
  const tag = value?.toLowerCase().replaceAll('_', '-') ?? '';
  if (/^zh-(tw|hk|mo|hant)(-|$)/.test(tag)) return 'zh-Hant';
  const base = tag.split('-')[0];
  return Object.hasOwn(localeNames, base) ? base as Locale : 'en';
}
const preference = 'docnative.locale';
const listeners = new Set<() => void>();
let active: Locale = 'en';
try { active = matchLocale(window.localStorage.getItem(preference)); } catch { /* Optional preference */ }
export const getLocale = () => active;
export const languageTag = () => active === 'zh' ? 'zh-CN' : active;
function apply(locale: Locale) {
  active = locale;
  if (typeof document !== 'undefined') document.documentElement.lang = languageTag();
  listeners.forEach(notify => notify());
}
apply(active);
export function setLocale(tag: string) {
  const next = matchLocale(tag);
  try { window.localStorage.setItem(preference, next); } catch { /* Keep the session setting */ }
  apply(next);
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function useLocale() { return useSyncExternalStore(subscribe, getLocale, getLocale); }
export function t(key: MessageKey | 'search.match', args: Record<string, string | number> = {}) {
  const id = key === 'search.match' ? (args.count === 1 ? 'search.match.one' : 'search.match.other') : key;
  return (catalogs[active][id] ?? en[id] ?? id).replace(/\{(\w+)\}/g, (token, name: string) => String(args[name] ?? token));
}
export function isMessageKey(value: string): value is MessageKey {
  return Object.hasOwn(en, value);
}
