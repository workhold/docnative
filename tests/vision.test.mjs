import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import { createServer as httpServer } from 'node:http';
import { after, test } from 'node:test';
import { createServer } from 'vite';
import { installVision } from '../desktop/vision.cjs';

const server = await createServer({
  configFile: false, appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
const api = await server.ssrLoadModule('/src/vision-api.ts');
const { db, loadImageSettings } = await server.ssrLoadModule('/src/db.ts');
const { recognitionKey } = await server.ssrLoadModule('/src/search.ts');
const { recognitionImages, modelEndpoint } = await server.ssrLoadModule('/src/recognition.ts');
const { protectKey, keyExpired, forgetSessionKey, remoteVision } = await server.ssrLoadModule('/src/remote-vision.ts');
after(async () => {
  db.close();
  await server.close();
});

const config = { protocol: 'openai', endpoint: 'https://example.org/v1', model: 'test-vision' };
test('Local vision remains loopback-only and remote URLs cannot carry credentials or parameters', () => {
  assert.throws(() => modelEndpoint(config.endpoint));
  assert.equal(modelEndpoint('http://localhost:11434/'), 'http://localhost:11434');
  const url = endpoint => api.visionEndpoint({ ...config, endpoint });
  const full = 'https://example.org/v1/chat/completions';
  for (const base of ['https://example.org', config.endpoint + '/', full]) assert.equal(url(base), full);
  assert.equal(url('https://example.org/proxy/v1'), 'https://example.org/proxy/v1/chat/completions');
  for (const base of ['https://user:pass@example.org', 'https://example.org?key=example', 'https://example.org#token',
    'http://example.org', 'file:///tmp', 'http://10.1.2.3.example.org']) assert.throws(() => url(base));
  const lan = { protocol: 'ollama', endpoint: 'http://192.168.1.10:11434/api' };
  assert.equal(api.validateTarget(lan, false), lan.endpoint + '/chat');
  assert.throws(() => api.validateTarget(lan, true));
  assert.notEqual(api.credentialScope(config), api.credentialScope({ ...config, protocol: 'ollama' }));
});

test('Local mock receives only the image, prompt and model request in the chosen format', async t => {
  const requests = [];
  const service = httpServer(async (req, res) => {
    let data = '';
    for await (const chunk of req) data += chunk;
    const body = JSON.parse(data);
    requests.push({ url: req.url, body, auth: req.headers.authorization });
    if (body.model === 'redirect') return res.writeHead(307, { Location: '/second' }).end();
    if (body.model === 'denied') return res.writeHead(401).end('do not echo secret');
    if (body.model === 'invalid') return res.end('{"message":{}}');
    const message = { content: '  searchable text  ' };
    res.end(JSON.stringify(req.url === '/api/chat' ? { message } : { choices: [{ message }] }));
  });
  service.listen(0, '127.0.0.1');
  await once(service, 'listening');
  t.after(() => service.close());
  const endpoint = 'http://127.0.0.1:' + service.address().port;
  const send = patch => api.requestDescription({ ...config, endpoint, image: 'YWJj', title: 'private title', ...patch },
    AbortSignal.timeout(3000));
  assert.deepEqual(await send({ secret: 'demo' }), { description: 'searchable text' });
  assert.equal(requests[0].url, '/v1/chat/completions');
  assert.equal(requests[0].auth, 'Bearer demo');
  assert.deepEqual(requests[0].body, {
    model: config.model, stream: false, messages: [{ role: 'user', content: [
      { type: 'text', text: api.prompt }, { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,YWJj' } },
    ] }],
  });
  assert.deepEqual(await send({ protocol: 'ollama' }), { description: 'searchable text' });
  assert.equal(requests[1].url, '/api/chat');
  assert.equal(requests[1].auth, undefined);
  assert.deepEqual(requests[1].body.messages, [{ role: 'user', content: api.prompt, images: ['YWJj'] }]);
  assert.deepEqual(await send({ model: 'denied' }), { failure: 'auth' });
  assert.deepEqual(await send({ model: 'invalid' }), { failure: 'response' });
  assert.deepEqual(await send({ model: 'redirect' }), { failure: 'network' });
  assert.equal(requests.length, 5);
});

test('The desktop bridge binds a saved key to one endpoint and rejects child frames', async () => {
  const handlers = new Map();
  const ipcMain = { handle: (key, fn) => handlers.set(key, fn), on: (key, fn) => handlers.set(key, fn) };
  const origin = 'app://docnative/';
  const sender = Object.assign(new EventEmitter(), { mainFrame: { url: origin } });
  const event = { sender, senderFrame: sender.mainFrame };
  const safeStorage = {
    isAsyncEncryptionAvailable: async () => true, getSelectedStorageBackend: () => 'gnome_libsecret',
    encryptStringAsync: async text => Buffer.from(text),
    decryptStringAsync: async buffer => ({ result: buffer.toString() }),
  };
  let sent = 0;
  installVision({ ipcMain, safeStorage, origin, getWindow: () => ({ webContents: sender }),
    api: { credentialScope: api.credentialScope, requestDescription: async req => {
      sent++;
      assert.equal(req.secret, 'test-value');
      return { description: 'hello' };
    } } });
  const seal = handlers.get('docnative:seal');
  const send = handlers.get('docnative:vision');
  const sealed = await seal(event, config, 'test-value');
  assert.ok(sealed);
  const request = { ...config, sealed, image: 'YWJj' };
  assert.deepEqual(await send(event, '1', { ...request, endpoint: 'https://other.example' }), { failure: 'secret' });
  assert.deepEqual(await send({ sender, senderFrame: { url: origin } }, '2', request), { failure: 'network' });
  assert.equal(sent, 0);
  assert.deepEqual(await send(event, '3', request), { description: 'hello' });
  assert.equal(sender.listenerCount('destroyed'), 0);
  safeStorage.isAsyncEncryptionAvailable = async () => false;
  assert.equal(await seal(event, config, 'test-value'), null);
});

test('Remote indexing includes only referenced live images, once, and never indexes credentials', async () => {
  const local = await loadImageSettings();
  assert.equal(local.provider, 'ocr');
  const remote = { ...config, credential: { storage: 'session', token: 'private-key-reference' } };
  const key = recognitionKey({ ...local, provider: 'remote', remote });
  assert.ok(!key.includes(remote.credential.token));
  assert.notEqual(key, recognitionKey({ ...local, provider: 'remote', remote: { ...remote, model: 'different' } }));
  assert.notEqual(key, recognitionKey({ ...local, provider: 'remote-both', remote }));
  await db.nodes.bulkPut([{ id: 'live' }, { id: 'deleted', trash: { at: 1 } }]);
  await db.searchIndex.bulkPut([
    { id: 'live', parts: ['attached', 'attached', 'file', 'missing'].map(assetId => ({ assetId })) },
    { id: 'deleted', parts: [{ assetId: 'trash' }] },
    { id: 'stale', parts: [{ assetId: 'gone' }] },
  ]);
  await db.assets.bulkPut(['attached', 'trash', 'orphan', 'gone', 'file'].map(id =>
    ({ id, mimeType: id === 'file' ? 'application/pdf' : 'image/png' })));
  assert.deepEqual((await recognitionImages(true)).map(asset => asset.id), ['attached']);
});

test('Session keys are never serialized and cannot be reused after a service change or removal', async t => {
  const sent = [];
  globalThis.window = {};
  t.after(() => { delete globalThis.window; });
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    sent.push([url, init.headers.Authorization]);
    return Response.json({ choices: [{ message: { content: 'sample' } }] });
  });
  const credential = await protectKey(config, 'session-value');
  assert.equal(credential.storage, 'session');
  assert.equal(keyExpired(credential), false);
  assert.ok(!JSON.stringify(credential).includes('session-value'));
  const send = (patch, signal = new AbortController().signal) =>
    remoteVision({ ...config, ...patch, credential }, 'YWJj', signal);
  await assert.rejects(send({ endpoint: 'https://other.example/v1' }));
  await assert.rejects(send({ protocol: 'ollama' }));
  await assert.rejects(send({}, AbortSignal.abort()), { name: 'AbortError' });
  assert.equal(await send({}), 'sample');
  forgetSessionKey(credential);
  assert.equal(keyExpired(credential), true);
  await assert.rejects(send({}));
  assert.deepEqual(sent, [['https://example.org/v1/chat/completions', 'Bearer session-value']]);
});
