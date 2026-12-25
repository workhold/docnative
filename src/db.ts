import { t } from './i18n';
import Dexie, { type EntityTable } from 'dexie';
import {
  byTreeOrder, defaultImageSettings, documentPath, documentUuid, editorKinds, typeLabel, type Annotation, type AssetRecord,
  type ContentRecord, type DocumentNode, type DocumentState, type ImageSettings, type EditorKind, type SearchPart,
} from './model';

type Preference = { id: 'initialized' | 'richIndexV2' | 'slideIndexV2' | 'documentUuids'; value: true } | { id: 'images'; value: ImageSettings }
  | { id: 'cloud'; value: import('./cloud').CloudBackup };
type LocalDatabase = Dexie & {
  nodes: EntityTable<DocumentNode, 'id'>;
  contents: EntityTable<ContentRecord, 'id'>;
  searchIndex: EntityTable<{ id: string; parts: SearchPart[] }, 'id'>;
  annotations: EntityTable<Annotation, 'id'>;
  assets: EntityTable<AssetRecord, 'id'>;
  settings: EntityTable<Preference, 'id'>;
};

export const db = new Dexie('DocNativeDocuments') as LocalDatabase;
db.version(1).stores({
  nodes: 'id, parentId, kind, starredAt', contents: 'id', annotations: 'id, docId, updatedAt',
  assets: 'id, mimeType', settings: 'id', searchIndex: 'id',
});

export async function prepareLibrary() {
  await db.transaction('rw', db.nodes, db.settings, async () => {
    if (!await db.settings.get('documentUuids')) {
      await db.nodes.filter(node => !node.uuid).modify(node => { node.uuid = documentUuid(node.id); });
      await db.settings.put({ id: 'documentUuids', value: true });
    }
    if (await db.settings.get('initialized')) return;
    const now = Date.now();
    const samples: Array<[string, string | null, EditorKind, string]> = [
      ['demo-plan', null, 'rich', 'Expedition brief'],
      ['demo-checklist', 'demo-plan', 'sheet', 'Equipment checklist'],
      ['demo-setup', 'demo-plan', 'markdown', 'Field guide'],
      ['demo-flow', 'demo-plan', 'canvas', 'Route map'],
      ['demo-brief', null, 'slides', 'Trip briefing'],
    ];
    await db.nodes.bulkAdd(samples.map(([id, parentId, kind, title], order) => ({
      id, uuid: documentUuid(id), parentId, kind, title, order, createdAt: now, updatedAt: now,
      starredAt: id === 'demo-plan' || id === 'demo-setup' ? now : 0,
    })));
    await db.settings.add({ id: 'initialized', value: true });
    await db.settings.put({ id: 'richIndexV2', value: true });
    await db.settings.put({ id: 'slideIndexV2', value: true });
  });
}

async function rebuildIndex(kind: 'rich' | 'slides') {
  const ids = await db.nodes.where('kind').equals(kind).primaryKeys();
  if (!ids.length) return true;
  const project = kind === 'rich' ? (await import('./editors/rich-index')).storedRichParts
    : (await import('./editors/slide-index')).storedSlideParts;
  let complete = true;
  for (const id of ids) {
    try {
      const record = await db.contents.get(id);
      if (!record || record.state.kind !== kind) continue;
      const parts = project(record.state.checkpoint);
      // Only refresh search results. An editor save during indexing always wins.
      await db.transaction('rw', db.contents, db.searchIndex, async () => {
        if ((await db.contents.get(id))?.revision === record.revision) await db.searchIndex.put({ id, parts });
      });
    } catch (error) {
      complete = false;
      console.error('Failed to update search index', id, error);
    }
  }
  return complete;
}

export async function updateLibraryIndex() {
  let complete = true;
  for (const [kind, key] of [['rich', 'richIndexV2'], ['slides', 'slideIndexV2']] as const) {
    if (await db.settings.get(key)) continue;
    if (await rebuildIndex(kind)) await db.settings.put({ id: key, value: true });
    else complete = false;
  }
  if (!complete) throw new Error(t('error.index'));
}

export async function createNode(parentId: string | null, kind: EditorKind, title: string, id: string = crypto.randomUUID()) {
  if (!editorKinds.includes(kind)) throw new Error(t('error.format'));
  return db.transaction('rw', db.nodes, async () => {
    const nodes = await db.nodes.filter(node => !node.trash).toArray();
    if (parentId && !nodes.some(node => node.id === parentId)) throw new Error(t('error.parent'));
    const siblings = nodes.filter(node => node.parentId === parentId).sort(byTreeOrder);
    let name = title.trim();
    if (!name) {
      const taken = new Set(siblings.map(item => item.title));
      const base = t('nav.untitled', { type: typeLabel(kind) });
      name = base;
      for (let suffix = 2; taken.has(name); suffix++) name = base + ' ' + suffix;
    }
    const now = Date.now();
    const node: DocumentNode = {
      id, uuid: documentUuid(id), parentId, kind, title: name, order: (siblings.at(-1)?.order ?? -1) + 1,
      createdAt: now, updatedAt: now, starredAt: 0,
    };
    await db.nodes.add(node);
    return node;
  });
}

export type Placement = 'before' | 'inside' | 'after';

export async function moveNode(sourceId: string, targetId: string | null, placement: Placement) {
  await db.transaction('rw', db.nodes, async () => {
    const nodes = await db.nodes.filter(node => !node.trash).toArray();
    const byId = new Map(nodes.map(node => [node.id, node]));
    const source = byId.get(sourceId);
    const target = targetId ? byId.get(targetId) : undefined;
    if (!source || (targetId && !target)) throw new Error(t('error.move'));
    if (targetId && documentPath(byId, targetId).some(node => node.id === sourceId)) {
      throw new Error(t('error.loop'));
    }
    const parentId = placement === 'inside' ? targetId : target?.parentId ?? null;
    const siblings = nodes.filter(node => node.id !== sourceId && node.parentId === parentId).sort(byTreeOrder);
    const index = placement === 'inside' || !target ? siblings.length : siblings.indexOf(target) + (placement === 'after' ? 1 : 0);
    siblings.splice(index, 0, { ...source, parentId });
    const changed = siblings.map((node, order) => ({ ...node, order })).filter(node => {
      const original = byId.get(node.id);
      return original?.order !== node.order || original.parentId !== node.parentId;
    });
    if (changed.length) await db.nodes.bulkPut(changed);
  });
}

export async function trashBranch(id: string) {
  return db.transaction('rw', db.nodes, async () => {
    const nodes = await db.nodes.filter(node => !node.trash).toArray();
    const root = nodes.find(node => node.id === id);
    if (!root) throw new Error(t('error.removed'));
    const children = new Map<string, DocumentNode[]>();
    for (const node of nodes) {
      if (!node.parentId) continue;
      const branch = children.get(node.parentId) ?? [];
      branch.push(node);
      children.set(node.parentId, branch);
    }
    const trash = { rootId: id, at: Date.now() };
    const branch = [root];
    for (const node of branch) branch.push(...(children.get(node.id) ?? []));
    await db.nodes.bulkPut(branch.map(node => ({ ...node, trash })));
  });
}

export async function restoreBranch(id: string) {
  return db.transaction('rw', db.nodes, async () => {
    const nodes = await db.nodes.toArray();
    const branch = nodes.filter(node => node.trash?.rootId === id);
    const root = branch.find(node => node.id === id);
    if (!root) throw new Error(t('error.restored'));
    // A separately trashed parent may still be in the bin.
    if (root.parentId && !nodes.some(node => node.id === root.parentId && !node.trash)) root.parentId = null;
    for (const item of branch) delete item.trash;
    await db.nodes.bulkPut(branch);
    return root;
  });
}

export async function toggleFavorite(id: string) {
  await db.transaction('rw', db.nodes, async () => {
    const node = await db.nodes.get(id);
    if (node) await db.nodes.update(id, { starredAt: node.starredAt ? 0 : Date.now() });
  });
}

export async function initializeContent(id: string, state: DocumentState, parts: SearchPart[], sample?: Annotation) {
  return db.transaction('rw', db.contents, db.searchIndex, db.annotations, async () => {
    const previous = await db.contents.get(id);
    if (previous) return previous;
    const record: ContentRecord = { id, revision: 1, state, parts };
    await db.contents.add(record);
    await db.searchIndex.put({ id, parts });
    if (sample) await db.annotations.add(sample);
    return record;
  });
}

export async function commitContent(id: string, revision: number, state: DocumentState, parts: SearchPart[], title?: string, preserveTime = false) {
  return db.transaction('rw', db.contents, db.nodes, db.searchIndex, async () => {
    const previous = await db.contents.get(id);
    if (previous?.revision !== revision) throw new Error(t('error.conflict'));
    const next = revision + 1;
    await db.contents.put({ id, revision: next, state, parts });
    await db.searchIndex.put({ id, parts });
    await db.nodes.update(id, { ...(!preserveTime && { updatedAt: Date.now() }), ...(title && { title }) });
    return next;
  });
}

export async function loadImageSettings() {
  const setting = await db.settings.get('images');
  return setting?.id === 'images' ? setting.value : defaultImageSettings;
}
