const { randomUUID } = require('node:crypto');
const { constants, openAsBlob } = require('node:fs');
const { lstat, mkdir, open, readdir, readFile, rename, rm, writeFile } = require('node:fs/promises');
const { Readable } = require('node:stream');
const path = require('node:path');

function installBackup({ ipcMain, dialog, safeStorage, origin, getWindow, userData, api }) {
  const grants = path.join(userData, 'backup-folders');
  // A single private scratch file also lets us clean up an interrupted upload
  // on the next launch. The app acquires its single-instance lock first.
  const scratch = path.join(userData, 'webdav-backup.partial');
  const cleanup = rm(scratch, { force: true }).catch(() => {});
  const validId = id => typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id);
  function trusted(event) {
    const frame = event.senderFrame;
    return frame && event.sender === getWindow()?.webContents && event.sender.mainFrame === frame && frame.url.startsWith(origin);
  }

  ipcMain.handle('docnative:choose-folder', async event => {
    if (!trusted(event)) return null;
    const result = await dialog.showOpenDialog(getWindow(), { properties: ['openDirectory', 'createDirectory'] });
    if (result.canceled || !result.filePaths.length) return null;
    // Only accept grants issued by the native picker, never a renderer-supplied path.
    const id = randomUUID();
    await mkdir(grants, { recursive: true, mode: 0o700 });
    await writeFile(path.join(grants, id), result.filePaths[0], { mode: 0o600, flag: 'wx' });
    return { id, name: result.filePaths[0] };
  });

  ipcMain.handle('docnative:release-folder', async (event, id) => {
    if (trusted(event) && validId(id)) await rm(path.join(grants, id), { force: true });
  });

  ipcMain.handle('docnative:seal-dav', async (event, account, secret) => {
    if (!trusted(event) || typeof secret !== 'string' || !secret || secret.length > 4096) return null;
    try {
      const scope = api.davScope(account);
      if (!await safeStorage.isAsyncEncryptionAvailable() ||
          (process.platform === 'linux' && safeStorage.getSelectedStorageBackend() === 'basic_text')) return null;
      const encrypted = await safeStorage.encryptStringAsync(JSON.stringify({ scope, secret }));
      return encrypted.toString('base64');
    } catch { return null; }
  });

  async function directoryFor(target) {
    if (target?.kind !== 'folder' || !validId(target.id)) throw Error('folder');
    return readFile(path.join(grants, target.id), 'utf8');
  }

  async function secretFor(target) {
    try {
      if (target.kind !== 'dav') throw Error('secret');
      const scope = api.davScope(target);
      let secret = target.secret;
      if (target.sealed) {
        const data = await safeStorage.decryptStringAsync(Buffer.from(target.sealed, 'base64'));
        const saved = JSON.parse(data.result);
        if (saved.scope !== scope) throw Error('secret');
        secret = saved.secret;
      }
      if (typeof secret === 'string' && secret) return secret;
    } catch { /* Do not expose OS credential errors to the renderer. */ }
    throw Error('secret');
  }

  function readError(target, error) {
    if (target?.kind === 'folder') return { error: 'folder' };
    return { error: ['auth', 'secret'].includes(error?.message) ? error.message : 'network' };
  }

  ipcMain.handle('docnative:backup-list', async (event, target) => {
    if (!trusted(event)) return { error: 'network' };
    try {
      if (target.kind === 'dav') return await api.listDav(target, await secretFor(target), AbortSignal.timeout(30000));
      const entries = await readdir(await directoryFor(target), { withFileTypes: true });
      return { names: entries.filter(entry => entry.isFile() && Number.isFinite(api.backupTime(entry.name))).map(entry => entry.name) };
    } catch (error) { return readError(target, error); }
  });

  // The renderer normally only needs the tree at the beginning of each gzip.
  // Pull chunks on demand, closing the underlying file/request after a preview.
  const reads = new Map();
  function stopRead(id) {
    const job = reads.get(id);
    if (!job) return;
    reads.delete(id);
    job.sender.off('destroyed', job.stop);
    clearTimeout(job.timer);
    job.controller.abort();
    void job.reader?.cancel().catch(() => {});
  }
  ipcMain.handle('docnative:backup-stop', (event, id) => {
    if (trusted(event)) stopRead(id);
  });
  ipcMain.handle('docnative:backup-read', async (event, id, target, filename) => {
    if (!trusted(event) || !validId(id)) return { error: 'network' };
    let job = reads.get(id);
    if (job?.busy || (job && target) || (!job && (!target || reads.size >= 3 ||
        typeof filename !== 'string' || !Number.isFinite(api.backupTime(filename))))) return { error: 'network' };
    if (!job) {
      const stop = () => stopRead(id);
      job = { target, sender: event.sender, stop, controller: new AbortController(), timer: setTimeout(stop, 15 * 60_000) };
      reads.set(id, job);
      job.sender.once('destroyed', stop);
    }
    job.busy = true;
    try {
      if (!job.reader) {
        const signal = job.controller.signal;
        if (target.kind === 'dav') {
          job.reader = (await api.readDav(target, await secretFor(target), filename, signal)).getReader();
        } else {
          const file = path.join(await directoryFor(target), filename);
          if (!(await lstat(file)).isFile()) throw Error('folder');
          const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
          job.reader = Readable.toWeb(handle.createReadStream({ signal }), { strategy: { highWaterMark: 1 } }).getReader();
        }
        signal.throwIfAborted();
      }
      const { done, value } = await job.reader.read();
      if (done) stopRead(id);
      return { bytes: done ? null : value };
    } catch (error) {
      stopRead(id);
      return readError(job.target, error);
    } finally { job.busy = false; }
  });

  // One bounded transfer at a time. Large archives cross IPC in chunks and
  // never appear under a restorable filename until the last byte is written.
  let active;
  async function discard(job) {
    job.sender.off('destroyed', job.abort);
    job.controller.abort();
    if (job.file) {
      await job.file.close().catch(() => {});
      await rm(job.temp, { force: true }).catch(() => {});
    }
    if (job === active) active = undefined;
  }

  ipcMain.handle('docnative:backup-start', async (event, id, target, size) => {
    if (!trusted(event) || active || !validId(id) || !Number.isSafeInteger(size) ||
        size <= 0 || size > 1025 * 1024 ** 2) return 'network';
    const job = active = { id, size, sender: event.sender, written: 0, controller: new AbortController() };
    job.abort = () => { void discard(job); };
    job.sender.once('destroyed', job.abort);
    try {
      let directory;
      if (target.kind === 'folder' && validId(target.id)) {
        directory = await directoryFor(target);
      } else if (target.kind === 'dav') {
        job.dav = { account: target, secret: await secretFor(target) };
        await cleanup;
      } else throw Error('folder');
      job.filename = api.backupFilename();
      job.temp = job.dav ? scratch : path.join(directory, '.' + job.filename + '.partial');
      if (!job.dav) job.destination = path.join(directory, job.filename);
      job.file = await open(job.temp, 'wx', 0o600);
      job.controller.signal.throwIfAborted();
      return null;
    } catch {
      await discard(job);
      return target?.kind === 'folder' ? 'folder' : job.dav ? 'quota' : 'secret';
    }
  });

  ipcMain.handle('docnative:backup-write', async (event, id, bytes) => {
    const job = active;
    if (!trusted(event) || !job?.file || job.id !== id || job.busy || !(bytes instanceof Uint8Array) ||
        bytes.length > 4 * 1024 ** 2 || job.written + bytes.length > job.size) return 'network';
    job.busy = true;
    try {
      await job.file.writeFile(bytes);
      job.written += bytes.length;
      return null;
    } catch { return 'quota'; }
    finally { job.busy = false; }
  });

  ipcMain.handle('docnative:backup-end', async (event, id, publish) => {
    const job = active;
    if (!trusted(event) || !job?.file || job.id !== id || job.busy) return 'network';
    job.busy = true;
    try {
      if (!publish || job.written !== job.size) return 'network';
      await job.file.sync();
      await job.file.close();
      if (job.dav) {
        const signal = AbortSignal.any([job.controller.signal, AbortSignal.timeout(15 * 60_000)]);
        return await api.putBackup(job.dav.account, job.dav.secret, job.filename, await openAsBlob(job.temp), signal);
      }
      await rename(job.temp, job.destination);
      return null;
    } catch { return job.dav ? 'network' : 'folder'; }
    finally { await discard(job); }
  });
}

module.exports = { installBackup };
