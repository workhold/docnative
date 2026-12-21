import { editorModules } from './editors/registry';
import { AssetClient, assetIdFor, isLocalAsset } from './assets';
import { db } from './db';
import { t } from './i18n';
import {
  byTreeOrder, documentUuid, editorKinds, isDocumentUuid, type Annotation, type AssetRecord, type ContentRecord, type DocumentNode,
} from './model';

const format = 'DocNative/1';
const maxBytes = 1024 ** 3;
interface Manifest {
  format: string;
  nodes: DocumentNode[];
  contents: ContentRecord[];
  annotations: Annotation[];
}
type AssetMetadata = Omit<AssetRecord, 'blob'> & { size: number };

export class BackupError extends Error {
  readonly code: 'backup.size' | 'backup.invalid' | 'error.removed';
  constructor(code: BackupError['code']) {
    super(t(code));
    this.code = code;
  }
}

// Preorder keeps parents before children and preserves the relative order of disjoint selections.
export function treeRows(nodes: DocumentNode[]) {
  const children = new Map<string | null, DocumentNode[]>();
  for (const node of [...nodes].sort(byTreeOrder)) {
    if (node.trash) continue;
    const list = children.get(node.parentId) ?? [];
    list.push(node);
    children.set(node.parentId, list);
  }
  const rows: { node: DocumentNode; depth: number }[] = [];
  const stack = (children.get(null) ?? []).map(node => ({ node, depth: 0 })).reverse();
  while (stack.length) {
    const row = stack.pop()!;
    rows.push(row);
    const branch = children.get(row.node.id) ?? [];
    for (let i = branch.length - 1; i >= 0; i--) stack.push({ node: branch[i], depth: row.depth + 1 });
  }
  return rows;
}

export function selectedTree(nodes: DocumentNode[], roots: ReadonlySet<string> | null) {
  const included = new Set<string>();
  const result: DocumentNode[] = [];
  for (const { node } of treeRows(nodes)) {
    const nested = node.parentId && included.has(node.parentId);
    if (roots && !nested && !roots.has(node.id)) continue;
    included.add(node.id);
    result.push(nested ? node : { ...node, parentId: null });
  }
  return result;
}

export async function createBackup(roots: ReadonlySet<string> | null) {
  // Unopened samples are generated from their original IDs. Materialize them before assigning fresh IDs.
  for (const node of selectedTree(await db.nodes.toArray(), roots)) {
    if (!node.id.startsWith('demo-') || await db.contents.get(node.id)) continue;
    const client = new AssetClient();
    try { await (await editorModules[node.kind]()).prepare(node, client); }
    finally { client.dispose(); }
  }
  // Background backups can overlap edits and moves. Read a consistent tree,
  // content, notes and assets before starting compression outside IndexedDB.
  const data = await db.transaction('r', [db.nodes, db.contents, db.annotations, db.searchIndex, db.assets], () => snapshot(roots));
  if (data.size > maxBytes) throw new BackupError('backup.size');
  return new Response(data.stream().pipeThrough(new CompressionStream('gzip'))).blob();
}

async function snapshot(roots: ReadonlySet<string> | null) {
  const nodes = selectedTree(await db.nodes.toArray(), roots);
  const ids = nodes.map(node => node.id);
  const selected = new Set(ids);
  if (!ids.length || (roots && [...roots].some(id => !selected.has(id)))) throw new BackupError('error.removed');
  const index = await db.searchIndex.bulkGet(ids);
  const contents = (await db.contents.bulkGet(ids)).flatMap((item, i) =>
    item ? [{ ...item, parts: index[i]?.parts ?? item.parts }] : []);
  const annotations = await db.annotations.where('docId').anyOf(ids).toArray();

  const { records, binary, references } = encodeManifest({ format, nodes, contents, annotations });
  const assets = (await db.assets.bulkGet([...references])).filter(asset => !!asset);
  const metadata = assets.map(({ blob, ...asset }) => ({ ...asset, size: blob.size }));
  // One UTF-8 JSON line, then editor buffers in traversal order, then raw attachment bytes.
  const header = '[' + records + ',' + JSON.stringify(metadata) + ']\n';
  return new Blob([header, ...binary, ...assets.map(asset => asset.blob)]);
}

function encodeManifest(manifest: Manifest) {
  // Attachments and videos can be present only in the editor checkpoint, outside the search index.
  const references = new Set<string>();
  function collect(text: string) {
    for (const match of text.matchAll(/docnative\/assets\/[a-f0-9]{64}/g)) references.add(match[0]);
  }
  const binary: Uint8Array<ArrayBuffer>[] = [];
  const records = JSON.stringify(manifest, (_, value) => {
    if (!(value instanceof Uint8Array)) return value;
    collect(new TextDecoder().decode(value));
    binary.push(value.slice());
    return { $docnativeBytes: value.byteLength };
  });
  collect(records);
  return { records, binary, references };
}

function check(ok: unknown): asserts ok {
  if (!ok) throw new Error(t('backup.invalid'));
}

function validateNodes(manifest: Manifest) {
  const { nodes } = manifest;
  check(manifest.format === format && Array.isArray(nodes) && nodes.length);
  const kinds = new Map<string, DocumentNode['kind']>();
  for (const node of nodes) {
    check(typeof node.id === 'string' && node.id && !kinds.has(node.id) && !node.trash &&
      (node.parentId === null || kinds.has(node.parentId)) && editorKinds.includes(node.kind) &&
      typeof node.title === 'string' && [node.order, node.createdAt, node.updatedAt, node.starredAt].every(Number.isFinite));
    // DocNative/1 archives from before cloud history used the original local ID.
    if (node.uuid === undefined) node.uuid = node.id;
    else check(isDocumentUuid(node.uuid));
    kinds.set(node.id, node.kind);
  }
  return kinds;
}

// DocNative/1 writes the tree first. Stop reading the compressed stream before
// the editor state and attachments. A restore still verifies the entire file.
export async function backupCatalog(stream: ReadableStream<Uint8Array<ArrayBuffer>>) {
  const reader = stream.pipeThrough(new DecompressionStream('gzip')).getReader();
  const decoder = new TextDecoder();
  const marker = ',"contents":';
  let prefix = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      check(!done);
      const start = Math.max(0, prefix.length - marker.length);
      prefix += decoder.decode(value, { stream: true });
      const end = prefix.indexOf(marker, start);
      if (end >= 0) {
        const [manifest] = JSON.parse(prefix.slice(0, end) + '}]');
        validateNodes(manifest);
        return manifest.nodes as DocumentNode[];
      }
      check(prefix.length <= 16 * 1024 ** 2);
    }
  } catch { throw new BackupError('backup.invalid'); }
  finally { await reader.cancel().catch(() => {}); }
}

async function readBackup(stream: ReadableStream<Uint8Array<ArrayBuffer>>, selection?: Pick<DocumentNode, 'id' | 'uuid'>) {
  const reader = stream.pipeThrough(new DecompressionStream('gzip')).getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let total = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error(t('backup.size'));
    }
    chunks.push(value);
  }
  const data = new Blob(chunks);
  let offset = 0;
  for (const chunk of chunks) {
    const end = chunk.indexOf(10);
    if (end >= 0) { offset += end + 1; break; }
    offset += chunk.length;
  }
  chunks.length = 0;
  function take(size: number) {
    check(Number.isSafeInteger(size) && size >= 0 && offset + size <= total);
    const start = offset;
    offset += size;
    return data.slice(start, offset);
  }
  const buffers: Promise<void>[] = [];
  const [manifest, metadata]: [Manifest, AssetMetadata[]] = JSON.parse(await data.slice(0, offset).text(), function (key, value) {
    if (!value || typeof value !== 'object' || !Object.hasOwn(value, '$docnativeBytes')) return value;
    const bytes = take(value.$docnativeBytes);
    buffers.push(bytes.arrayBuffer().then(buffer => { this[key] = new Uint8Array(buffer); }));
    return null;
  });
  await Promise.all(buffers);
  let { nodes, annotations, contents } = manifest;
  const kinds = validateNodes(manifest);
  check(Array.isArray(contents) && Array.isArray(annotations) && Array.isArray(metadata));
  const seen = new Set<string>();
  for (const { id, state, parts } of contents) {
    check(kinds.has(id) && kinds.get(id) === state.kind && !seen.has(id) && Array.isArray(parts) &&
      parts.every(part => typeof part.text === 'string' && typeof part.label === 'string'));
    seen.add(id);
    if (state.kind === 'canvas') check(state.value?.scene);
    else if (state.kind === 'sheet') check(state.bundle?.baseline?.snapshot && state.bundle.update instanceof Uint8Array);
    else check(state.checkpoint instanceof Uint8Array && state.checkpoint.length);
  }
  for (const note of annotations) {
    check(kinds.has(note.docId) && kinds.get(note.docId) === note.anchor.kind && note.anchor.value &&
      typeof note.body === 'string' && typeof note.quote === 'string' && Number.isFinite(note.updatedAt));
  }
  let references: Set<string> | undefined;
  if (selection) {
    const node = nodes.find(n => n.id === selection.id && n.uuid === selection.uuid);
    check(node);
    nodes = [{ ...node, parentId: null }];
    contents = contents.filter(item => item.id === node.id);
    annotations = annotations.filter(item => item.docId === node.id);
    references = encodeManifest({ format, nodes, contents, annotations }).references;
  }
  const assets: AssetRecord[] = [];
  for (const { size, ...asset } of metadata) {
    check(isLocalAsset(asset.id) && typeof asset.mimeType === 'string' && typeof asset.name === 'string');
    const blob = take(size).slice(0, size, asset.mimeType);
    check(await assetIdFor(blob) === asset.id);
    if (!references || references.has(asset.id)) assets.push({ ...asset, blob });
  }
  check(offset === total);
  return { nodes, contents, annotations, assets };
}

export async function restoreBackup(file: Blob | ReadableStream<Uint8Array<ArrayBuffer>>, parentId: string | null,
  selection?: Pick<DocumentNode, 'id' | 'uuid'>) {
  const backup = await readBackup(file instanceof Blob ? file.stream() : file, selection).catch(error => {
    throw new Error(error?.message === t('backup.size') ? error.message : t('backup.invalid'));
  });
  const ids = new Map(backup.nodes.map(node => [node.id, crypto.randomUUID()]));
  return db.transaction('rw', db.nodes, db.contents, db.annotations, db.searchIndex, db.assets, async () => {
    const existing = await db.nodes.toArray();
    if (parentId !== null && !existing.some(node => node.id === parentId && !node.trash)) throw new Error(t('error.parent'));
    let order = existing.reduce((next, node) => !node.trash && node.parentId === parentId ? Math.max(next, node.order + 1) : next, 0);
    // A first restore on another device retains the history. Local copies
    // (including copies of trashed documents) must not share future versions.
    const used = new Set(existing.map(node => node.uuid));
    const nodes = backup.nodes.map(node => {
      const id = ids.get(node.id)!;
      const uuid = used.has(node.uuid) ? id : documentUuid(node.uuid);
      used.add(uuid);
      return {
        ...node, id, uuid, parentId: node.parentId === null ? parentId : ids.get(node.parentId)!,
        order: node.parentId === null ? order++ : node.order,
      };
    });
    const contents = backup.contents.map(item => ({ ...item, id: ids.get(item.id)!, revision: 1 }));
    const existingAssets = await db.assets.bulkGet(backup.assets.map(asset => asset.id));
    await db.assets.bulkAdd(backup.assets.filter((_, index) => !existingAssets[index]));
    await db.nodes.bulkAdd(nodes);
    await db.contents.bulkAdd(contents);
    await db.searchIndex.bulkAdd(contents.map(({ id, parts }) => ({ id, parts })));
    await db.annotations.bulkAdd(backup.annotations.map(note => ({ ...note, id: crypto.randomUUID(), docId: ids.get(note.docId)! })));
    return nodes;
  });
}
