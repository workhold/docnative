import { t } from './i18n';
import { typeLabel } from './model';

const segments = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
const first = (value: string) => segments.segment(value)[Symbol.iterator]().next().value?.segment;

export function titleIcon(value: string) {
  return first(value) === value && /\p{Extended_Pictographic}|^\p{Regional_Indicator}{2}$|^[#*0-9]\uFE0F?\u20E3$/u.test(value)
    ? value : null;
}

export function splitTitleIcon(title: string, draft = false) {
  const icon = first(title);
  if (icon && titleIcon(icon)) {
    const rest = title.slice(icon.length);
    const text = rest.replace(/^[ \t\u00a0]+/, '');
    if (rest !== text && (draft || text.trim())) return { icon, text };
  }
  return { icon: null, text: title };
}

export function lineTitle(kind: 'rich' | 'markdown', source: string) {
  const first = source.split(/\r?\n/, 1)[0];
  const text = kind === 'markdown' ? first.replace(/^\s{0,3}#{1,6}(?:\s+|$)/, '') : first;
  return text.trim().slice(0, 160).replace(/[\uD800-\uDBFF]$/, '') || t('nav.untitled', { type: typeLabel(kind) });
}
