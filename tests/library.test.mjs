import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { after, beforeEach, test } from 'node:test';
import { createServer } from 'vite';
import * as Y from 'yjs';
import { YjsDocument } from '@smartdoca/slate/yjs';

// Use the app's own TypeScript loader, with no network listener or on-disk database.
const server = await createServer({
  configFile: false, appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
const library = await server.ssrLoadModule('/src/db.ts');
const { db, createNode, initializeContent, moveNode, restoreBranch, trashBranch } = library;
const { byTreeOrder, editorKinds } = await server.ssrLoadModule('/src/model.ts');
const { groupSearchHits, loadSearchParts, searchLibrary } = await server.ssrLoadModule('/src/search.ts');
beforeEach(async () => {
  for (const table of db.tables) await table.clear();
});
after(async () => {
  db.close();
  await server.close();
});

async function visibleNodes() {
  const nodes = await db.nodes.filter(node => !node.trash).toArray();
  return new Map(nodes.map(node => [node.id, node]));
}

test('搜索每篇默认显示三条，只展开指定文档，省略的结果不参与键盘导航', () => {
  const makeHits = (id, count) => Array.from({ length: count }, (_, i) => ({ doc: { id }, id: id + i }));
  const hits = [...makeHits('a', 5), ...makeHits('b', 4), ...makeHits('c', 3)];
  const collapsed = groupSearchHits(hits);
  assert.deepEqual(collapsed.groups.map(g => [g.total, g.items.length, g.start]), [[5, 3, 0], [4, 3, 3], [3, 3, 6]]);
  assert.equal(collapsed.results[3].id, 'b0');
  const expanded = groupSearchHits(hits, new Set(['a']));
  assert.deepEqual(expanded.groups.map(g => g.items.length), [5, 3, 3]);
  assert.equal(expanded.results[3].id, 'a3');
  assert.equal(expanded.groups[1].start, 5);
});

test('同名文档按 ID 分组，键盘顺序与组内命中顺序一致', () => {
  const a = { id: 'a', title: 'Pine Lake' };
  const b = { id: 'b', title: 'Pine Lake' };
  const title = { doc: a, kind: 'title' };
  const note = { doc: b, kind: 'note' };
  const image = { doc: a, kind: 'ocr' };
  const { groups, results } = groupSearchHits([title, note, image]);
  assert.deepEqual(groups.map(group => group.items), [[title, image], [note]]);
  assert.deepEqual(results, [title, image, note]);
  for (const { start, items } of groups) {
    assert.deepEqual(results.slice(start, start + items.length), items);
  }
});

test('Every editor can be a top-level document and a parent, with its own content and star', async () => {
  assert.deepEqual(editorKinds, ['rich', 'markdown', 'sheet', 'canvas', 'slides']);
  await assert.rejects(createNode(null, 'folder', 'Invalid'), /document format/);
  assert.equal(await db.nodes.count(), 0);
  for (const kind of editorKinds) {
    const parent = await createNode(null, kind, 'Parent ' + kind);
    const child = await createNode(parent.id, kind, 'Child ' + kind);
    const entry = await initializeContent(parent.id, { kind }, [{ text: 'Top level ' + kind, label: 'Text' }]);
    await library.toggleFavorite(parent.id);
    const nodes = await visibleNodes();
    assert.ok(nodes.get(parent.id).starredAt);
    assert.equal(nodes.get(child.id).starredAt, 0);
    const results = searchLibrary('Top level ' + kind, 'text', nodes, await loadSearchParts('text', false), []);
    assert.deepEqual(results.map(hit => hit.doc.id), [parent.id]);
    await moveNode(child.id, null, 'inside');
    assert.equal((await db.nodes.get(child.id)).parentId, null);
    await moveNode(parent.id, child.id, 'inside');
    assert.equal((await db.nodes.get(parent.id)).parentId, child.id);
    assert.deepEqual(await db.contents.get(parent.id), entry);
  }
});

test('The sample tree contains only documents, with an editable parent at the top', async () => {
  await library.prepareLibrary();
  const nodes = await visibleNodes();
  assert.deepEqual([...nodes.values()].map(doc => doc.kind).sort(), [...editorKinds].sort());
  assert.equal(nodes.get('demo-plan').parentId, null);
  assert.equal(nodes.get('demo-plan').kind, 'rich');
  assert.equal(nodes.get('demo-checklist').parentId, 'demo-plan');
  assert.equal(nodes.get('demo-brief').parentId, null);
});

test('同级默认标题不重复，跨层级移动和排序不会形成循环', async () => {
  const parent = await createNode(null, 'rich', '笔记');
  const first = await createNode(parent.id, 'rich', '');
  const second = await createNode(parent.id, 'rich', '');
  assert.equal(second.title, first.title + ' 2');
  const third = await createNode(null, 'markdown', '第三篇');
  const order = async () => (await db.nodes.where('parentId').equals(parent.id).toArray()).sort(byTreeOrder).map(n => n.id);
  await moveNode(third.id, first.id, 'before');
  assert.deepEqual(await order(), [third.id, first.id, second.id]);
  await moveNode(third.id, second.id, 'after');
  assert.deepEqual(await order(), [first.id, second.id, third.id]);
  await moveNode(third.id, first.id, 'inside');
  await assert.rejects(moveNode(parent.id, third.id, 'inside'), /another destination/);
  assert.equal((await db.nodes.get(third.id)).parentId, first.id);
  assert.equal((await db.nodes.get(parent.id)).parentId, null);
});

test('回收整棵子树后隐藏搜索命中，恢复时保留内容、收藏、批注及原层级', async () => {
  const parent = await createNode(null, 'canvas', '项目');
  const doc = await createNode(parent.id, 'markdown', '计划');
  const note = { id: 'local-note', docId: doc.id, body: '离线验收', quote: '计划', updatedAt: 1 };
  const content = await initializeContent(doc.id, { kind: 'markdown', checkpoint: new Uint8Array([1]) },
    [{ text: '验收步骤', label: '正文' }], note);
  await library.toggleFavorite(doc.id);
  const parts = await loadSearchParts('text', false);
  const search = async () => searchLibrary('验收', 'all', await visibleNodes(), parts, [note]);
  assert.equal((await search()).length, 2);
  await trashBranch(parent.id);
  assert.equal((await search()).length, 0);
  await assert.rejects(createNode(doc.id, 'rich', '子文档'));
  await restoreBranch(parent.id);
  const restored = await db.nodes.get(doc.id);
  assert.equal(restored.parentId, parent.id);
  assert.ok(restored.starredAt);
  assert.deepEqual(await db.contents.get(doc.id), content);
  assert.deepEqual(await db.annotations.get(note.id), note);
  assert.equal((await search()).length, 2);
});

test('单独回收的子文档可以在父级仍被回收时独立恢复', async () => {
  const parent = await createNode(null, 'slides', '汇报');
  const doc = await createNode(parent.id, 'sheet', '任务');
  await trashBranch(doc.id);
  await trashBranch(parent.id);
  assert.equal((await restoreBranch(doc.id)).parentId, null);
  await restoreBranch(parent.id);
  assert.equal((await db.nodes.get(doc.id)).parentId, null);
});

test('初始库直接检索到未打开的示例，清空内容后不复用示例', async () => {
  await library.prepareLibrary();
  const nodes = await visibleNodes();
  const query = async () => searchLibrary('North Ridge', 'text', nodes, await loadSearchParts('text', false), []);
  assert.equal((await query()).length, 4);
  await initializeContent('demo-checklist', { kind: 'sheet' }, []);
  assert.equal((await query()).length, 3);
});

test('图片搜索按当前识别配置、图片说明及全半角筛选', async () => {
  const doc = await createNode(null, 'canvas', '设计');
  const assetId = 'sample';
  await db.assets.add({ id: assetId, recognition: { key: 'local', text: 'QA-017', description: '验收单' } });
  await initializeContent(doc.id, { kind: 'canvas' }, [{ text: '截图', label: '画布图片', assetId }]);
  const nodes = await visibleNodes();
  const parts = await loadSearchParts('local', true);
  const search = (term, scope = 'images') => searchLibrary(term, scope, nodes, parts, []);
  assert.equal(search('ｑａ-017')[0].kind, 'ocr');
  assert.equal(search('验收单')[0].kind, 'vision');
  assert.equal(search('截图')[0].assetId, assetId);
  assert.equal(search('QA', 'text').length, 0);
  assert.equal(searchLibrary('QA', 'images', nodes, await loadSearchParts('other', true), []).length, 0);
});

test('索引升级能读取 Mermaid，保留文档版本、编辑时间及代码相对锚点', async () => {
  const doc = await createNode(null, 'rich', '图表');
  const code = 'flowchart LR\n A --> B';
  const ydoc = new Y.Doc();
  const runtime = new YjsDocument(ydoc);
  try {
    runtime.initialize([{ id: 'graph', type: 'mermaid', code, children: [{ text: '' }] }]);
    const anchor = runtime.createCodeCommentAnchor({ blockId: 'graph', value: code, start: 0, end: 9 });
    const record = await initializeContent(doc.id, { kind: 'rich', checkpoint: Y.encodeStateAsUpdate(ydoc) }, []);
    await library.updateLibraryIndex();
    assert.deepEqual(await db.contents.get(doc.id), record);
    assert.deepEqual(await db.nodes.get(doc.id), doc);
    assert.equal((await db.searchIndex.get(doc.id)).parts[0].text, code);
    assert.deepEqual(runtime.resolveTextCommentAnchor(anchor).codeInputRange, [0, 9]);
    await library.commitContent(doc.id, 1, record.state, record.parts);
    await assert.rejects(library.commitContent(doc.id, 1, record.state, []), /Another window/);
    assert.equal((await db.contents.get(doc.id)).revision, 2);
  } finally {
    runtime.destroy();
    ydoc.destroy();
  }
});

const { createBackup, restoreBackup, backupCatalog } = await server.ssrLoadModule('/src/backup.ts');
const { assetIdFor } = await server.ssrLoadModule('/src/assets.ts');

test('Existing documents keep their UUIDs, samples and trashed nodes gain stable identities', async () => {
  await library.prepareLibrary();
  const user = await createNode(null, 'rich', 'Same');
  await trashBranch(user.id);
  await db.nodes.toCollection().modify(node => { delete node.uuid; });
  await db.settings.delete('documentUuids');
  await library.prepareLibrary();
  const nodes = await db.nodes.toArray();
  assert.equal(nodes.length, 6);
  assert.equal(new Set(nodes.map(n => n.uuid)).size, nodes.length);
  assert.equal(nodes.find(n => n.trash).uuid, user.id);
  for (const node of nodes) assert.match(node.uuid, /^[a-f0-9-]{36}$/);
  await library.prepareLibrary();
  assert.deepEqual(await db.nodes.toArray(), nodes);
});

test('One document restores without its parent, children or unrelated data and follows its UUID to another device', async () => {
  const other = await createNode(null, 'markdown', 'Same');
  const doc = await createNode(other.id, 'markdown', 'Same');
  const child = await createNode(doc.id, 'markdown', 'Same');
  for (const node of [other, doc, child]) {
    const blob = new Blob([node.id]);
    const asset = await assetIdFor(blob);
    await db.assets.add({ id: asset, name: node.id, mimeType: 'text/plain', blob });
    await initializeContent(node.id, { kind: 'markdown', checkpoint: new TextEncoder().encode(asset) },
      [{ label: 'Text', text: node.id }]);
    await db.annotations.add({ id: node.id, docId: node.id, anchor: { kind: 'markdown', value: { from: 1 } },
      body: node.id, quote: 'note', createdAt: 1, updatedAt: 1 });
  }
  const file = await createBackup(null);
  const catalog = await backupCatalog(file.stream());
  assert.deepEqual(catalog.map(n => n.uuid), [other.uuid, doc.uuid, child.uuid]);
  for (const table of db.tables) await table.clear();
  const target = await createNode(null, 'rich', 'Destination');
  await assert.rejects(restoreBackup(file, target.id, { id: doc.id, uuid: other.uuid }));
  assert.equal(await db.nodes.count(), 1);
  const restored = await restoreBackup(file, target.id, catalog[1]);
  assert.equal(restored.length, 1);
  const [copy] = restored;
  assert.equal(copy.parentId, target.id);
  assert.notEqual(copy.id, doc.id);
  assert.equal(copy.uuid, doc.uuid);
  assert.deepEqual(await db.contents.toCollection().primaryKeys(), [copy.id]);
  assert.deepEqual(await db.searchIndex.toArray(), [{ id: copy.id, parts: [{ label: 'Text', text: doc.id }] }]);
  assert.deepEqual((await db.annotations.toArray()).map(n => [n.docId, n.body]), [[copy.id, doc.id]]);
  assert.deepEqual((await db.assets.toArray()).map(a => a.name), [doc.id]);
  await moveNode(copy.id, null, 'inside');
  await db.nodes.update(copy.id, { title: 'Renamed' });
  const next = await createBackup(new Set([copy.id]));
  const [entry] = await backupCatalog(next.stream());
  assert.equal(entry.uuid, doc.uuid);
  assert.equal(entry.title, 'Renamed');
  const [another] = await restoreBackup(file, null, catalog[1]);
  assert.notEqual(another.uuid, copy.uuid);
  assert.equal((await db.nodes.get(copy.id)).title, 'Renamed');
});

test('Reading an older archive uses the original UUID. A damaged stream never restores from the catalog alone', async () => {
  const node = await createNode(null, 'rich', 'Legacy');
  const archive = await createBackup(null);
  const raw = await new Response(archive.stream().pipeThrough(new DecompressionStream('gzip'))).text();
  const manifest = JSON.parse(raw);
  delete manifest[0].nodes[0].uuid;
  const file = await new Response(new Blob([JSON.stringify(manifest) + '\n']).stream().pipeThrough(new CompressionStream('gzip'))).blob();
  const [entry] = await backupCatalog(file.stream());
  assert.equal(entry.uuid, node.id);
  await db.nodes.clear();
  await assert.rejects(restoreBackup(file.slice(0, -2), null, entry));
  assert.equal(await db.nodes.count(), 0);
  const [copy] = await restoreBackup(file, null, entry);
  assert.equal(copy.uuid, node.id);
});

test('Subtree backups deduplicate overlapping selections and restore independent copies under a destination', async () => {
  const parent = await createNode(null, 'rich', 'Parent');
  const first = await createNode(parent.id, 'markdown', 'First');
  const child = await createNode(first.id, 'sheet', 'Child');
  const leaf = await createNode(child.id, 'canvas', 'Leaf');
  const second = await createNode(null, 'slides', 'Second');
  await trashBranch((await createNode(child.id, 'rich', 'Deleted')).id);
  await library.toggleFavorite(leaf.id);
  const blob = new Blob(['attachment'], { type: 'text/plain' });
  const id = await assetIdFor(blob);
  await db.assets.add({ id, blob, name: 'example', mimeType: blob.type });
  await db.assets.add({ id: await assetIdFor(new Blob(['private'])), blob: new Blob(['private']) });
  const checkpoint = new TextEncoder().encode('Document with ' + id);
  await initializeContent(first.id, { kind: 'markdown', checkpoint }, [{ text: 'Searchable', label: 'Text' }]);
  const { createExlsxBaseline, restoreExlsxDocument } = await import('@smartdoca/sheet/yjs');
  const bundle = await createExlsxBaseline({
    id: child.id, name: 'Child', appVersion: '0.25.1', locale: 'enUS', styles: {}, sheetOrder: ['s'],
    sheets: { s: { id: 's', name: 'Sheet 1', rowCount: 10, columnCount: 10, cellData: { 0: { 0: { v: 'Test' } } } } },
  }, child.id);
  await initializeContent(child.id, { kind: 'sheet', bundle }, []);
  await db.annotations.add({ id: 'note', docId: first.id, anchor: { kind: 'markdown', value: { from: 1 } },
    body: 'Test', quote: 'Document', createdAt: 1, updatedAt: 2 });
  const file = await createBackup(new Set([second.id, first.id, leaf.id]));
  await db.assets.clear();
  const copies = await restoreBackup(file, parent.id);
  assert.deepEqual(copies.map(n => n.title), ['First', 'Child', 'Leaf', 'Second']);
  assert.deepEqual(copies.map(n => n.parentId), [parent.id, copies[0].id, copies[1].id, parent.id]);
  assert.deepEqual([copies[0].order, copies[3].order], [1, 2]);
  assert.ok(copies[2].starredAt);
  assert.deepEqual((await db.contents.get(copies[0].id)).state.checkpoint, checkpoint);
  const restoredBundle = (await db.contents.get(copies[1].id)).state.bundle;
  assert.deepEqual(restoredBundle.update, bundle.update);
  assert.equal(restoredBundle.baseline.workbookId, child.id);
  const workbook = await restoreExlsxDocument(restoredBundle);
  workbook.destroy();
  assert.equal((await db.searchIndex.get(copies[0].id)).parts[0].text, 'Searchable');
  const note = await db.annotations.where('docId').equals(copies[0].id).first();
  assert.notEqual(note.id, 'note');
  assert.equal(note.body, 'Test');
  assert.equal(await (await db.assets.get(id)).blob.text(), 'attachment');
  const again = await restoreBackup(file, null);
  assert.equal(again[0].parentId, null);
  assert.notEqual(again[0].id, copies[0].id);
  assert.equal(await db.assets.count(), 1);
  assert.equal(await db.annotations.count(), 3);
});

test('Full backup excludes trash and rejects damaged files and missing destinations without partial writes', async () => {
  await createNode(null, 'rich', 'Keep');
  await trashBranch((await createNode(null, 'canvas', 'Trash')).id);
  const file = await createBackup(null);
  await assert.rejects(restoreBackup(file.slice(0, -3), null));
  await assert.rejects(restoreBackup(file, 'missing'));
  assert.equal(await db.nodes.count(), 2);
  assert.deepEqual((await restoreBackup(file, null)).map(n => n.title), ['Keep']);
});

const { importFile } = await server.ssrLoadModule('/src/import-file.ts');

test('DOCX import creates a searchable child with an independent editable checkpoint', async () => {
  const { exportDocument } = await import('@smartdoca/slate/conversion');
  const parent = await createNode(null, 'rich', 'Parent');
  const file = await exportDocument([{ id: 'heading', type: 'paragraph', children: [{ text: '中文 example' }] }],
    { format: 'docx', filename: 'sample.docx' });
  const { node } = await importFile(parent.id, 'rich', 'Sample', new File([file.blob], 'sample.DOCX'));
  assert.equal(node.parentId, parent.id);
  assert.equal((await db.searchIndex.get(node.id)).parts[0].text, '中文 example');
  const doc = new Y.Doc();
  const runtime = new YjsDocument(doc);
  try {
    runtime.restore((await db.contents.get(node.id)).state.checkpoint);
    assert.equal(runtime.getValue()[0].children[0].text, '中文 example');
  } finally {
    runtime.destroy();
    doc.destroy();
  }
});

test('Import rejects wrong types, unreadable files and missing destinations without creating documents', async () => {
  await assert.rejects(importFile(null, 'sheet', 'Wrong', new File(['example'], 'sample.md')));
  await assert.rejects(importFile(null, 'rich', 'Corrupt', new File(['broken'], 'sample.docx')));
  await assert.rejects(importFile('missing', 'rich', 'Orphan', new File(['# Example'], 'sample.md')), /parent|destination/i);
  for (const table of db.tables) assert.equal(await table.count(), 0);
});

const { splitTitleIcon, titleIcon, lineTitle } = await server.ssrLoadModule('/src/title.ts');
const richEditor = await server.ssrLoadModule('/src/editors/rich.tsx');
const markdownEditor = await server.ssrLoadModule('/src/editors/markdown.tsx');

test('Title icons require a single emoji grapheme followed by a separator and text', () => {
  for (const icon of ['🏳️‍🌈', '👩🏽‍💻', '🇨🇳', '1️⃣']) {
    assert.equal(titleIcon(icon), icon);
    assert.deepEqual(splitTitleIcon(icon + '\u00a0 Plan'), { icon, text: 'Plan' });
  }
  assert.equal(titleIcon('📚🚀'), null);
  assert.equal(splitTitleIcon('📚Plan').icon, null);
  assert.equal(splitTitleIcon('📚 ').icon, null);
  assert.equal(splitTitleIcon('📚 ', true).icon, '📚');
  assert.equal(lineTitle('markdown', '  ### 📚 Plan\r\nMore'), '📚 Plan');
  assert.equal(lineTitle('markdown', '#hashtag\nMore'), '#hashtag');
  assert.equal(lineTitle('markdown', '\nMore'), 'Untitled · Markdown');
});

test('Rich title migration keeps old body IDs and modification time, then renames atomically', async () => {
  const doc = await createNode(null, 'rich', 'Old');
  const ydoc = new Y.Doc();
  const runtime = new YjsDocument(ydoc);
  try {
    runtime.initialize([{ id: 'original', type: 'paragraph', children: [{ text: 'Body' }] }]);
    await initializeContent(doc.id, { kind: 'rich', checkpoint: Y.encodeStateAsUpdate(ydoc) }, []);
  } finally { runtime.destroy(); ydoc.destroy(); }
  const existing = await richEditor.prepare(doc);
  assert.equal((await db.nodes.get(doc.id)).updatedAt, doc.updatedAt);
  await richEditor.renameStored(existing, '📈 Old');
  await assert.rejects(richEditor.renameStored(existing, 'Stale'));
  assert.equal((await db.nodes.get(doc.id)).title, '📈 Old');
  const record = await richEditor.prepare(await db.nodes.get(doc.id));
  assert.deepEqual(record.parts.map(part => part.text), ['📈 Old', 'Body']);
  assert.equal(record.parts[1].target.blockId, 'original');
  assert.deepEqual((await db.searchIndex.get(doc.id)).parts, record.parts);
});

test('Markdown imports and closed document renames use the first line and retain formatting and body', async () => {
  const file = new File(['## **Old**\n\nBody'], 'file.md');
  const { node } = await importFile(null, 'markdown', 'file', file);
  assert.equal(node.title, '**Old**');
  const record = await markdownEditor.prepare(node);
  await markdownEditor.renameStored(record, 'New');
  assert.equal((await db.nodes.get(node.id)).title, '**New**');
  assert.deepEqual((await db.searchIndex.get(node.id)).parts.map(part => part.text), ['## **New**', 'Body']);
});

test('Legacy Markdown adopts the first line without rewriting its content or modification time', async () => {
  const { initializeMarkdownDocument, encodeMarkdownCheckpoint } = await import('@smartdoca/markdown');
  const node = await createNode(null, 'markdown', 'File name');
  const doc = new Y.Doc();
  initializeMarkdownDocument(doc, '# 📚 First\nBody');
  const checkpoint = encodeMarkdownCheckpoint(doc);
  doc.destroy();
  await initializeContent(node.id, { kind: 'markdown', checkpoint }, []);
  const record = await markdownEditor.prepare(node);
  const synced = await db.nodes.get(node.id);
  assert.equal(synced.title, '📚 First');
  assert.equal(synced.updatedAt, node.updatedAt);
  assert.deepEqual(record.state.checkpoint, checkpoint);
  assert.equal((await markdownEditor.prepare(synced)).revision, record.revision);
});

test('Rich notes retain text and media order across a checkpoint and a closed title rename', async () => {
  const { createEditor } = await import('slate');
  const { captureRichNote } = await server.ssrLoadModule('/src/editors/rich-annotations.tsx');
  const node = await createNode(null, 'rich', 'Before');
  const editor = createEditor();
  editor.isVoid = element => element.type === 'attachment';
  editor.children = [
    { id: 'heading', type: 'paragraph', title: 'h1', children: [{ text: 'Before\nKeep this' }] },
    { id: 'body', type: 'paragraph', children: [{ text: '🌿 North' }] },
    { id: 'file', type: 'attachment', name: 'map.txt', path: 'map.txt', children: [{ text: '' }] },
    { id: 'end', type: 'paragraph', children: [{ text: 'Ridge trail' }] },
  ];
  editor.selection = { anchor: { path: [3, 0], offset: 5 }, focus: { path: [1, 0], offset: 3 } };
  const doc = new Y.Doc();
  const runtime = new YjsDocument(doc);
  try {
    runtime.initialize(editor.children);
    const handle = { editor, getCodeSelection: () => null };
    const note = captureRichNote(handle, runtime, null);
    assert.equal(note.quote, 'North\nmap.txt\nRidge');
    assert.equal(captureRichNote(handle, runtime, null, 'file').quote, 'map.txt');
    const record = await initializeContent(node.id,
      { kind: 'rich', firstLineTitle: true, checkpoint: Y.encodeStateAsUpdate(doc) }, []);
    await richEditor.renameStored(record, 'After');
    const saved = await db.contents.get(node.id);
    assert.equal(saved.parts[0].text, 'After\nKeep this');
    const copy = new Y.Doc();
    const restored = new YjsDocument(copy);
    try {
      restored.restore(saved.state.checkpoint);
      const [start, media, end] = note.anchor.value.parts;
      assert.equal(media.blockId, 'file');
      assert.ok(restored.resolveTextCommentAnchor(start));
      assert.ok(restored.resolveTextCommentAnchor(end));
    } finally { restored.destroy(); copy.destroy(); }
  } finally { runtime.destroy(); doc.destroy(); }
});

test('Markdown rejects foreign checkpoints before a closed rename can overwrite them', async () => {
  const node = await createNode(null, 'markdown', 'Original');
  const doc = new Y.Doc();
  doc.getText('other').insert(0, 'Unrelated content');
  const record = await initializeContent(node.id, { kind: 'markdown', checkpoint: Y.encodeStateAsUpdate(doc) }, []);
  doc.destroy();
  await assert.rejects(markdownEditor.renameStored(record, 'Changed'));
  assert.deepEqual(await db.contents.get(node.id), record);
  assert.deepEqual(await db.nodes.get(node.id), node);
});

test('Canvas search preserves nested object targets and legacy local image references', async () => {
  const { canvasParts } = await server.ssrLoadModule('/src/editors/canvas-index.ts');
  const assetId = 'docnative/assets/' + 'a'.repeat(64);
  const parts = canvasParts({ scene: { children: [{ id: 'group', children: [
    { id: 'caption', tag: 'Text', text: 'Pine Lake' },
    { tag: 'Image', data: { id: 'picture', resourcePath: assetId } },
    { tag: 'Image', id: 'other', url: 'https://example.org/photo' },
  ] }] } });
  assert.deepEqual(parts.map(part => [part.target.elementId, part.text, part.assetId]),
    [['caption', 'Pine Lake', undefined], ['picture', '', assetId]]);
});

test('Existing slide tables and charts are searchable by object without rewriting the presentation', async () => {
  const { createPresentation, createYDocument, resolveAnchor } = await import('@smartdoca/slides/core');
  const node = await createNode(null, 'slides', 'Results');
  const deck = createPresentation();
  const slideId = deck.slideOrder[0];
  const slide = deck.slides[slideId];
  const transform = slide.elements[slide.elementOrder[0]].transform;
  slide.elements = {
    table: { id: 'table', type: 'table', transform, name: 'Places', cells: [['Ridge', 'Valley']] },
    chart: { id: 'chart', type: 'chart', transform, chartType: 'bar', title: 'Elevation',
      labels: ['Ridge'], values: [2789], color: '#123456' },
  };
  slide.elementOrder = ['table', 'chart'];
  const doc = createYDocument(deck);
  try {
    const record = await initializeContent(node.id, { kind: 'slides', checkpoint: Y.encodeStateAsUpdate(doc) }, []);
    await db.settings.put({ id: 'richIndexV2', value: true });
    await library.updateLibraryIndex();
    const parts = await loadSearchParts('', false);
    const nodes = await visibleNodes();
    for (const [term, id] of [['Valley', 'table'], ['Places', 'table'], ['Elevation', 'chart'], ['2789', 'chart']]) {
      const hit = searchLibrary(term, 'text', nodes, parts, [])[0];
      assert.deepEqual(hit.target, { kind: 'slide-object', slideId, elementId: id });
      assert.ok(resolveAnchor(doc, { type: 'element', slideId, elementId: hit.target.elementId }));
    }
    assert.deepEqual(await db.contents.get(node.id), record);
    assert.deepEqual(await db.nodes.get(node.id), node);
  } finally { doc.destroy(); }
});

test('Spreadsheet searches wait for the provider, skip cancelled queries and leave default case handling intact', async () => {
  const { findCells } = await server.ssrLoadModule('/src/editors/sheet-find.ts');
  let stage = 2;
  const listeners = new Set();
  const calls = [];
  const univerAPI = {
    getCurrentLifecycleStage: () => stage,
    Enum: { LifecycleStages: { Steady: 3 } },
    addEvent(name, callback) {
      assert.equal(name, 'LifeCycleChanged');
      listeners.add(callback);
      return { dispose: () => listeners.delete(callback) };
    },
  };
  const handle = {
    getRuntime: () => ({ univerAPI }),
    createTextFinder(query, options) {
      calls.push([query, options]);
      return { findAll: () => [{ sheetId: 's', startRow: 6, startColumn: 0 }] };
    },
  };
  const first = new AbortController();
  const cancelled = findCells(handle, 'cam', false, first.signal);
  first.abort();
  assert.equal(await cancelled, null);
  assert.equal(listeners.size, 0);
  const current = findCells(handle, 'camera', false, new AbortController().signal);
  assert.equal(calls.length, 0);
  stage = 3;
  listeners.forEach(callback => callback());
  assert.equal((await current).total, 1);
  assert.equal(listeners.size, 0);
  await findCells(handle, 'Camera', true, new AbortController().signal);
  assert.deepEqual(calls, [['camera', undefined], ['Camera', { matchCase: true }]]);
});
