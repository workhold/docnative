// Only the primary app frame can invoke these operations. The API key is bound
// to the service URL and never returned to the renderer after encryption.
function installVision({ ipcMain, safeStorage, origin, getWindow, api }) {
  const requests = new Map();
  function trusted(event) {
    const frame = event.senderFrame;
    return frame && event.sender === getWindow()?.webContents && event.sender.mainFrame === frame && frame.url.startsWith(origin);
  }

  ipcMain.handle('docnative:seal', async (event, target, secret) => {
    if (!trusted(event) || typeof secret !== 'string' || !secret || secret.length > 8192) return null;
    try {
      const scope = api.credentialScope(target);
      if (!await safeStorage.isAsyncEncryptionAvailable() ||
        (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')) return null;
      const encrypted = await safeStorage.encryptStringAsync(JSON.stringify({ scope, secret }));
      return encrypted.toString('base64');
    } catch { return null; }
  });

  ipcMain.handle('docnative:vision', async (event, id, request) => {
    if (!trusted(event) || typeof id !== 'string' || requests.has(id) || !request) return { failure: 'network' };
    const controller = new AbortController();
    const cancel = () => controller.abort();
    const sender = event.sender;
    requests.set(id, controller);
    sender.once('destroyed', cancel);
    try {
      if (request.sealed) {
        const data = await safeStorage.decryptStringAsync(Buffer.from(request.sealed, 'base64'));
        const saved = JSON.parse(data.result);
        if (saved.scope !== api.credentialScope(request)) return { failure: 'secret' };
        request.secret = saved.secret;
      }
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(120000)]);
      return await api.requestDescription(request, signal);
    } catch {
      return { failure: 'secret' };
    } finally {
      sender.off('destroyed', cancel);
      requests.delete(id);
    }
  });
  ipcMain.on('docnative:cancel-vision', (event, id) => {
    if (trusted(event)) requests.get(id)?.abort();
  });
}

module.exports = { installVision };
