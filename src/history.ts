import { backupCatalog, restoreBackup } from './backup';
import { davConnection, type DesktopTarget, type Destination } from './cloud';
import { t, type MessageKey } from './i18n';
import type { DocumentNode } from './model';
import { backupTime, davFilenames, listDav, readDav } from './webdav';

export interface CloudVersion {
  filename: string;
  node: DocumentNode;
}

export class HistoryError extends Error {
  constructor(readonly code: MessageKey) { super(t(code)); }
}

function readFailure(reason?: string) {
  return new HistoryError(reason === 'secret' ? 'cloud.secret' : reason === 'auth' ? 'history.auth' : 'history.failed');
}

function connection(target: Destination): DesktopTarget {
  if (target.provider === 'folder') {
    if ('id' in target.folder) return { kind: 'folder', id: target.folder.id };
    throw readFailure();
  }
  const account = davConnection(target);
  if (!account) throw readFailure('secret');
  return account;
}

export async function listBackups(target: Destination, signal: AbortSignal) {
  let names: string[];
  if (target.provider === 'folder' && !('id' in target.folder)) {
    names = [];
    const folder = target.folder as FileSystemDirectoryHandle & { values(): AsyncIterable<FileSystemHandle> };
    for await (const handle of folder.values()) {
      signal.throwIfAborted();
      if (handle.kind === 'file') names.push(handle.name);
    }
  } else {
    const source = connection(target);
    const reply = window.docnative ? await window.docnative.listBackups(source)
      : source.kind === 'dav' && source.secret
        ? await listDav(source, source.secret, AbortSignal.any([signal, AbortSignal.timeout(30000)]))
          .catch(error => ({ error: error.message }))
        : { error: 'folder' };
    if ('error' in reply) throw readFailure(reply.error);
    if ('names' in reply) names = reply.names;
    else if (source.kind === 'dav') names = davFilenames(source, reply.xml);
    else throw readFailure();
  }
  return [...new Set(names)].filter(name => Number.isFinite(backupTime(name)))
    .sort((a, b) => backupTime(b) - backupTime(a) || b.localeCompare(a));
}

async function readCloudFile<T>(target: Destination, filename: string, signal: AbortSignal,
  consume: (stream: ReadableStream<Uint8Array<ArrayBuffer>>) => Promise<T>) {
  signal.throwIfAborted();
  if (!Number.isFinite(backupTime(filename))) throw readFailure();
  if (target.provider === 'folder' && !('id' in target.folder)) {
    const handle = await target.folder.getFileHandle(filename).catch(() => { throw readFailure(); });
    const file = await handle.getFile().catch(() => { throw readFailure(); });
    return consume(file.stream());
  }
  const source = connection(target);
  const bridge = window.docnative;
  if (!bridge) {
    if (source.kind !== 'dav' || !source.secret) throw readFailure('secret');
    const stream = await readDav(source, source.secret, filename, signal)
      .catch(error => { throw readFailure(error.message); });
    return consume(stream);
  }
  const id = crypto.randomUUID();
  let started = false;
  let failure: Error | undefined;
  const stop = () => bridge.stopBackupRead(id).catch(() => {});
  signal.addEventListener('abort', stop, { once: true });
  try {
    return await consume(new ReadableStream<Uint8Array<ArrayBuffer>>({
      async pull(controller) {
        signal.throwIfAborted();
        const reply = started ? await bridge.readBackup(id) : await bridge.readBackup(id, source, filename);
        started = true;
        if ('error' in reply) {
          failure = readFailure(reply.error);
          controller.error(failure);
        } else if (reply.bytes) controller.enqueue(reply.bytes);
        else controller.close();
      },
    }));
  } catch (error) { throw failure ?? error; }
  finally {
    signal.removeEventListener('abort', stop);
    await stop();
  }
}

export function cloudCatalog(target: Destination, filename: string, signal: AbortSignal) {
  return readCloudFile(target, filename, AbortSignal.any([signal, AbortSignal.timeout(60000)]), backupCatalog);
}

export function restoreCloudVersion(target: Destination, { filename, node }: CloudVersion, parentId: string | null) {
  return readCloudFile(target, filename, AbortSignal.timeout(15 * 60000),
    stream => restoreBackup(stream, parentId, node));
}
