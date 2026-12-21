import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { EventEmitter, once } from 'node:events';
import { createServer as httpServer } from 'node:http';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from 'vite';
import { installBackup } from '../desktop/backup.cjs';

const server = await createServer({
  configFile: false, appType: 'custom', server: { middlewareMode: true, ws: false, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
const { db, createNode } = await server.ssrLoadModule('/src/db.ts');
const { restoreBackup } = await server.ssrLoadModule('/src/backup.ts');
const { nextRun, prepareDav, cloudAction, loadCloud, sendBackup } = await server.ssrLoadModule('/src/cloud.ts');
const api = await server.ssrLoadModule('/src/webdav.ts');
after(async () => {
  db.close();
  await server.close();
});

const schedule = { frequency: 'weekly', time: '08:15', weekday: 1 };
test('Local schedules align to the next hour, day or weekday, including at exact boundaries', () => {
  const monday = new Date(2026, 11, 28, 8, 15);
  const next = (frequency, now = monday.getTime()) => nextRun({ ...schedule, frequency }, now);
  assert.equal(next('off'), undefined);
  assert.equal(next('hourly'), new Date(2026, 11, 28, 9).getTime());
  assert.equal(next('daily'), new Date(2026, 11, 29, 8, 15).getTime());
  assert.equal(next('weekly', monday.getTime() - 1), monday.getTime());
  assert.equal(next('weekly'), new Date(2027, 0, 4, 8, 15).getTime());
});

async function davServer(t) {
  const uploads = [];
  const service = httpServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    uploads.push({ method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(chunks) });
    if (req.url.startsWith('/redirect/')) return res.writeHead(307, { Location: '/other' }).end();
    if (req.url.startsWith('/deny/')) return res.writeHead(401).end('private error');
    if (req.url.startsWith('/full/')) return res.writeHead(507).end();
    res.writeHead(201).end();
  });
  service.listen(0, '127.0.0.1');
  await once(service, 'listening');
  t.after(() => service.close());
  return { base: 'http://127.0.0.1:' + service.address().port, uploads };
}

test('WebDAV uses a fixed collection, refuses redirects and reports authorization and quota errors', async t => {
  const { base, uploads } = await davServer(t);
  for (const endpoint of ['http://example.com', 'https://user:pass@dav.example', 'file:///tmp', 'https://dav.example/?token=bad']) {
    assert.throws(() => api.collection({ endpoint, username: 'user' }));
  }
  const put = name => api.putBackup({ endpoint: base + '/' + name, username: 'user' }, 'password',
    'test.docnative.gz', new Blob(['sample']), AbortSignal.timeout(3000));
  assert.equal(await put('redirect'), 'network');
  assert.equal(await put('deny'), 'auth');
  assert.equal(await put('full'), 'quota');
  assert.equal(uploads.length, 3);
});

test('One catch-up per missed schedule, scoped restoration, no secrets, and no premature success on failure', async t => {
  const { base, uploads } = await davServer(t);
  globalThis.window = {};
  t.after(() => { delete globalThis.window; });
  const target = await prepareDav('webdav', { endpoint: base + '/dav/备份', username: 'example' }, 'test-password');
  await assert.rejects(prepareDav('webdav', { ...target, username: 'other' }, '', target));
  const parent = await createNode(null, 'rich', 'Parent');
  await createNode(parent.id, 'markdown', 'Child');
  await createNode(null, 'sheet', 'Excluded');
  let flushed = 0;
  const flush = async () => { flushed++; };
  await cloudAction('save', flush, { target, roots: [parent.id], schedule });
  const saved = await loadCloud();
  assert.ok(!JSON.stringify(saved).includes('test-password'));
  assert.ok(saved.next > Date.now());
  await db.settings.put({ id: 'cloud', value: { ...saved, next: Date.now() - 30 * 86400000 } });
  await Promise.all([cloudAction('scheduled', flush), cloudAction('scheduled', flush)]);
  await cloudAction('scheduled', flush);
  assert.equal(uploads.length, 1);
  assert.equal(flushed, 1);
  const sent = uploads[0];
  assert.equal(sent.method, 'PUT');
  assert.match(decodeURIComponent(sent.url), /^\/dav\/备份\/DocNative-.*\.docnative\.gz$/);
  assert.equal(sent.headers.authorization, 'Basic ' + Buffer.from('example:test-password').toString('base64'));
  assert.equal(sent.headers['if-none-match'], '*');
  const last = await loadCloud();
  assert.ok(last.last && last.next > Date.now());
  const blob = new Blob([sent.body]);
  const raw = await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).text();
  assert.ok(!raw.includes('test-password') && !raw.includes(target.credential.session));
  const restored = await restoreBackup(blob, null);
  assert.deepEqual(restored.map(node => node.title), ['Parent', 'Child']);
  assert.equal(restored[1].parentId, restored[0].id);
  await assert.rejects(cloudAction('now', async () => { throw Error('unsaved changes'); }));
  assert.equal((await loadCloud()).last, last.last);
  assert.equal((await loadCloud()).failure, 'cloud.failed');
  assert.equal(uploads.length, 1);
  await cloudAction('now', flush);
  assert.equal(uploads.length, 2);
  assert.notEqual(uploads[1].url, sent.url);
  assert.equal((await loadCloud()).failure, undefined);
  const success = (await loadCloud()).last;
  await cloudAction('save', flush, { target, roots: [parent.id], schedule: { ...schedule, frequency: 'off' } });
  assert.equal((await loadCloud()).next, undefined);
  assert.equal((await loadCloud()).last, success);
  await cloudAction('scheduled', flush);
  assert.equal(uploads.length, 2);
  await db.nodes.delete(parent.id);
  await assert.rejects(cloudAction('now', flush));
  assert.equal((await loadCloud()).failure, 'cloud.missing');
  assert.equal(uploads.length, 2);
  await cloudAction('forget', flush);
  assert.equal(await loadCloud(), null);
  assert.equal(await sendBackup(target, blob), 'secret');
});

test('Desktop backup accepts only picked folders, publishes complete files and binds credentials to one URL', async t => {
  const profile = await mkdtemp(path.join(tmpdir(), 'docnative-test-'));
  const directory = await mkdtemp(path.join(tmpdir(), 'docnative-backup-'));
  t.after(async () => {
    await rm(profile, { recursive: true });
    await rm(directory, { recursive: true });
    delete globalThis.window;
  });
  const handlers = new Map();
  const origin = 'app://docnative/';
  const sender = Object.assign(new EventEmitter(), { mainFrame: { url: origin } });
  const event = { sender, senderFrame: sender.mainFrame };
  installBackup({
    origin, userData: profile, api, getWindow: () => ({ webContents: sender }),
    ipcMain: { handle: (name, handler) => handlers.set(name, handler) },
    dialog: { showOpenDialog: async () => ({ filePaths: [directory] }) },
    safeStorage: {
      isAsyncEncryptionAvailable: async () => true, getSelectedStorageBackend: () => 'gnome_libsecret',
      encryptStringAsync: async text => Buffer.from(text),
      decryptStringAsync: async buffer => ({ result: buffer.toString() }),
    },
  });
  const invoke = name => (...args) => handlers.get('docnative:' + name)(event, ...args);
  const bridge = {
    startBackup: invoke('backup-start'), writeBackup: invoke('backup-write'), endBackup: invoke('backup-end'),
    sealPassword: invoke('seal-dav'),
    releaseFolder: invoke('release-folder'),
  };
  globalThis.window = { docnative: bridge };
  assert.equal(await handlers.get('docnative:choose-folder')({ sender, senderFrame: { url: origin } }), null);
  const folder = await invoke('choose-folder')();
  const id = crypto.randomUUID();
  assert.ok(await bridge.startBackup(id, { kind: 'folder', id: directory }, 30));
  assert.equal(await bridge.startBackup(id, { kind: 'folder', id: folder.id }, 30), null);
  await bridge.writeBackup(id, new Uint8Array(5));
  assert.ok(await bridge.endBackup(id, true));
  assert.deepEqual(await readdir(directory), []);
  const buffer = Buffer.alloc(5 * 1024 ** 2, 23);
  buffer[buffer.length - 1] = 42;
  assert.equal(await sendBackup({ provider: 'folder', folder }, new Blob([buffer])), null);
  const files = await readdir(directory);
  assert.equal(files.length, 1);
  assert.match(files[0], /^DocNative-.*\.docnative\.gz$/);
  assert.deepEqual(await readFile(path.join(directory, files[0])), buffer);
  await cloudAction('save', async () => {}, { target: { provider: 'folder', folder }, roots: null, schedule });
  await cloudAction('forget', async () => {});
  assert.equal(await bridge.startBackup(id, { kind: 'folder', id: folder.id }, 30), 'folder');
  assert.deepEqual(await readdir(directory), files);

  const { base, uploads } = await davServer(t);
  const target = await prepareDav('webdav', { endpoint: base + '/folder/', username: 'user' }, 'test');
  assert.equal(await sendBackup({ ...target, endpoint: base + '/other/' }, new Blob([buffer])), 'secret');
  assert.equal(await sendBackup(target, new Blob([buffer])), null);
  assert.equal(uploads.length, 1);
  assert.deepEqual(uploads[0].body, buffer);
  assert.equal(sender.listenerCount('destroyed'), 0);
  assert.ok(!(await readdir(profile)).includes('webdav-backup.partial'));
});
