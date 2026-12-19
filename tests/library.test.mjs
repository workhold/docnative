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
const { loadSearchParts, searchLibrary } = await server.ssrLoadModule('/src/search.ts');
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
