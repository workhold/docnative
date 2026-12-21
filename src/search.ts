import { isMessageKey, t } from './i18n';
import { db } from './db';
import { usesOcr, usesRemote, type Annotation, type DocumentNode, type ImageSettings, type SearchTarget } from './model';
import { sampleParts } from './samples';

export type SearchScope = 'all' | 'text' | 'images' | 'notes';
export interface SearchHit {
  id: string;
  doc: DocumentNode;
  kind: 'title' | 'text' | 'ocr' | 'vision' | 'note';
  label: string;
  text: string;
  target?: SearchTarget;
  assetId?: string;
  note?: Annotation;
}

const normalize = (text: string) => text.normalize('NFKC').toLowerCase();

export function recognitionKey(settings: ImageSettings) {
  return JSON.stringify([
    settings.provider, ...(usesOcr(settings.provider) ? [settings.languages] : []),
    ...(usesRemote(settings.provider) ? [settings.remote?.protocol, settings.remote?.endpoint, settings.remote?.model]
      : settings.provider !== 'ocr' ? [settings.endpoint, settings.model] : []),
  ]);
}

export function snippet(text: string, query: string) {
  const normalized = normalize(text);
  const indices = normalize(query.trim()).split(/\s+/).map(term => normalized.indexOf(term)).filter(index => index >= 0);
  const index = indices.length ? Math.min(...indices) : 0;
  const start = Math.max(0, index - 16);
  const finish = Math.min(text.length, Math.max(start + 82, index + query.length));
  return `${start ? '…' : ''}${text.slice(start, finish)}${finish < text.length ? '…' : ''}`;
}

type IndexedPart = Omit<SearchHit, 'doc'> & { docId: string; normalized: string };

// Keep the small projections in memory only during a search. Typing another
// character should not load every image blob from IndexedDB again.
export async function loadSearchParts(key: string, includeImages: boolean) {
  const index = new Map(sampleParts);
  for (const record of await db.searchIndex.toArray()) index.set(record.id, record.parts);
  const ids = new Set<string>();
  if (includeImages) {
    for (const parts of index.values()) for (const part of parts) if (part.assetId) ids.add(part.assetId);
  }
  const assets = ids.size ? await db.assets.bulkGet([...ids]) : [];
  const recognized = new Map(assets.flatMap(asset => asset?.recognition?.key === key ? [[asset.id, asset.recognition]] : []));
  const entries: IndexedPart[] = [];
  for (const [docId, parts] of index) {
    for (const [index, part] of parts.entries()) {
      const id = docId + ':' + index;
      const { text, label, target, assetId } = part;
      if (text) entries.push({ id, docId, kind: 'text', label, text, target, assetId, normalized: normalize(text) });
      const recognition = assetId && recognized.get(assetId);
      if (!recognition) continue;
      for (const [kind, label, text] of [
        ['ocr', '@search.ocr', recognition.text], ['vision', '@search.vision', recognition.description],
      ] as const) if (text) entries.push({
        id: id + ':' + kind, docId, kind, label, text, target, assetId, normalized: normalize(text),
      });
    }
  }
  return entries;
}

export const resultLimit = 120;

export const previewLimit = 3;

export function groupSearchHits(hits: SearchHit[], expandedDocs: ReadonlySet<string> = new Set()) {
  const byDocument = new Map<string, SearchHit[]>();
  for (const hit of hits.slice(0, resultLimit)) {
    const group = byDocument.get(hit.doc.id);
    if (group) group.push(hit);
    else byDocument.set(hit.doc.id, [hit]);
  }
  // Keyboard navigation follows the same order as the grouped list.
  const results: SearchHit[] = [];
  const groups = Array.from(byDocument.values(), matches => {
    const doc = matches[0].doc;
    const expanded = expandedDocs.has(doc.id);
    const items = expanded ? matches : matches.slice(0, previewLimit);
    const start = results.length;
    results.push(...items);
    return { doc, items, start, expanded, total: matches.length };
  });
  return { groups, results };
}

export function searchLibrary(query: string, scope: SearchScope, nodes: ReadonlyMap<string, DocumentNode>,
  parts: IndexedPart[], notes: Annotation[]) {
  const terms = normalize(query.trim()).split(/\s+/).filter(Boolean);
  const hits: SearchHit[] = [];
  if (!terms.length) return hits;
  const matches = (value: string) => terms.every(term => value.includes(term));
  if (scope === 'all' || scope === 'text') {
    for (const doc of nodes.values()) {
      if (!matches(normalize(doc.title))) continue;
      hits.push({ id: doc.id + ':title', doc, kind: 'title', text: doc.title, label: t('home.titlecolumn') });
      if (hits.length > resultLimit) return hits;
    }
  }
  if (scope === 'all' || scope === 'notes') {
    for (const note of notes) {
      const doc = nodes.get(note.docId);
      if (!doc || note.resolvedAt || !matches(normalize(note.body))) continue;
      hits.push({ id: note.id + ':note', doc, kind: 'note', label: t('nav.notes'), text: note.body, note });
      if (hits.length > resultLimit) return hits;
    }
  }
  if (scope !== 'notes') {
    for (const part of parts) {
      if (scope === 'images' && !part.assetId || scope === 'text' && part.kind !== 'text') continue;
      const doc = nodes.get(part.docId);
      if (!doc || !matches(part.normalized)) continue;
      hits.push({ ...part, doc });
      if (hits.length > resultLimit) break;
    }
  }
  return hits;
}

// Only host-written part labels are localized. Sheet names and user content stay intact.
export function searchLabel(label: string) {
  const slide = /^(?:@slide:|第 )(\d+)(?: 页(?: · 图片)?)?$/.exec(label);
  if (slide) return t('editor.slide', { page: slide[1] });
  const legacy: Record<string, string> = {
    '正文': 'toolbar.paragraph', '小标题': 'editor.heading', '图片': 'common.image', '代码块': 'toolbar.codeblock',
    '流程图': 'toolbar.flowchart', '思维导图': 'toolbar.mindmap', '公式': 'toolbar.formula', '附件': 'toolbar.attachment',
    '视频': 'editor.video', '表格图片': 'editor.sheetimage', '画布对象': 'editor.object', '画布图片': 'editor.canvasimage',
  };
  const key = label.startsWith('@') ? label.slice(1) : Object.hasOwn(legacy, label) ? legacy[label] : '';
  return isMessageKey(key) ? t(key) : label;
}
