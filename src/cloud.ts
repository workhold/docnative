import { BackupError, createBackup } from './backup';
import { db } from './db';
import { t, type MessageKey } from './i18n';
import { backupFilename, collection, davScope, putBackup, type DavAccount, type UploadFailure } from './webdav';

export const davPresets = {
  jianguo: 'https://dav.jianguoyun.com/dav/',
  pan123: 'https://webdav.123pan.cn/webdav/',
  koofr: 'https://app.koofr.net/dav/Koofr/',
  webdav: '',
};
export type Provider = 'folder' | keyof typeof davPresets;
export type Folder = { id: string; name: string } | FileSystemDirectoryHandle;
type Credential = { sealed: string } | { session: string };
type DavTarget = DavAccount & { provider: keyof typeof davPresets; credential: Credential };
export type Destination = { provider: 'folder'; folder: Folder } | DavTarget;
export type DesktopTarget = { kind: 'folder'; id: string } | (DavAccount & { kind: 'dav'; secret?: string; sealed?: string });
export interface Schedule {
  frequency: 'off' | 'hourly' | 'daily' | 'weekly';
  time: string;
  weekday: number;
}
export interface BackupPlan {
  target: Destination;
  schedule: Schedule;
  roots: string[] | null;
}
export interface CloudBackup extends BackupPlan {
  next?: number;
  last?: number;
  failure?: MessageKey;
}

const sessionPasswords = new Map<string, { scope: string; secret: string }>();
export function hasPassword(credential: Credential) {
  return 'sealed' in credential || sessionPasswords.has(credential.session);
}

export async function releaseFolder(folder: Folder) {
  if ('id' in folder) await window.docnative?.releaseFolder(folder.id).catch(() => {});
}

export async function prepareDav(provider: keyof typeof davPresets, account: DavAccount,
  password: string, previous?: Destination): Promise<DavTarget> {
  let endpoint;
  const username = account.username.trim();
  try { endpoint = collection({ endpoint: account.endpoint.trim(), username }); }
  catch { throw Error(t('cloud.endpoint')); }
  const target = { provider, endpoint, username };
  if (!password) {
    if (previous && previous.provider !== 'folder' && davScope(previous) === davScope(target) &&
      hasPassword(previous.credential)) return previous;
    throw Error(t('cloud.secret'));
  }
  const sealed = await window.docnative?.sealPassword(target, password);
  if (sealed) return { ...target, credential: { sealed } };
  const session = crypto.randomUUID();
  sessionPasswords.set(session, { scope: davScope(target), secret: password });
  return { ...target, credential: { session } };
}

// Calendar-based times remain local across DST boundaries. After a missed
// period the scheduler runs once, then advances from the current time.
export function nextRun(schedule: Schedule, now: number): number | undefined {
  const { frequency, time, weekday } = schedule;
  if (frequency === 'off') return;
  const date = new Date(now);
  if (frequency === 'hourly') {
    date.setHours(date.getHours() + 1, 0, 0, 0);
  } else {
    const [hours, minutes] = time.split(':').map(Number);
    if (frequency === 'weekly') date.setDate(date.getDate() + (weekday - date.getDay() + 7) % 7);
    date.setHours(hours, minutes, 0, 0);
    if (date.getTime() <= now) date.setDate(date.getDate() + (frequency === 'weekly' ? 7 : 1));
  }
  return date.getTime();
}

async function writeDesktop(target: DesktopTarget, blob: Blob): Promise<UploadFailure | null> {
  const bridge = window.docnative!;
  const id = crypto.randomUUID();
  const error = await bridge.startBackup(id, target, blob.size);
  if (error) return error;
  const chunk = 4 * 1024 ** 2;
  try {
    for (let offset = 0; offset < blob.size; offset += chunk) {
      const bytes = new Uint8Array(await blob.slice(offset, offset + chunk).arrayBuffer());
      const failure = await bridge.writeBackup(id, bytes);
      if (failure) {
        await bridge.endBackup(id, false);
        return failure;
      }
    }
    return await bridge.endBackup(id, true);
  } catch {
    await bridge.endBackup(id, false).catch(() => {});
    return 'network';
  }
}

async function writeFolder(folder: Folder, blob: Blob): Promise<UploadFailure | null> {
  if ('id' in folder) return window.docnative ? writeDesktop({ kind: 'folder', id: folder.id }, blob) : 'folder';
  const filename = backupFilename();
  try {
    const file = await folder.getFileHandle(filename, { create: true });
    try {
      const writable = await file.createWritable();
      await blob.stream().pipeTo(writable);
    } catch {
      await folder.removeEntry(filename).catch(() => {});
      return 'folder';
    }
    return null;
  } catch { return 'folder'; }
}

export function davConnection(target: DavTarget) {
  const { endpoint, username, credential } = target;
  const account = { endpoint, username };
  if ('sealed' in credential) return window.docnative ? { kind: 'dav' as const, ...account, sealed: credential.sealed } : null;
  const stored = sessionPasswords.get(credential.session);
  if (!stored || stored.scope !== davScope(account)) return null;
  return { kind: 'dav' as const, ...account, secret: stored.secret };
}

export async function sendBackup(target: Destination, blob: Blob): Promise<UploadFailure | null> {
  if (target.provider === 'folder') return writeFolder(target.folder, blob);
  const connection = davConnection(target);
  if (!connection) return 'secret';
  if (window.docnative) return writeDesktop(connection, blob);
  if (!('secret' in connection)) return 'secret';
  return putBackup(connection, connection.secret, backupFilename(), blob, AbortSignal.timeout(15 * 60_000));
}

export async function loadCloud() {
  const item = await db.settings.get('cloud');
  return item?.id === 'cloud' ? item.value : null;
}

async function savePlan(previous: CloudBackup | null, plan: BackupPlan) {
  const { target, schedule } = plan;
  const old = previous?.target;
  let sameDestination = false;
  if (old?.provider === 'folder') {
    const folder = old.folder;
    if (target.provider === 'folder') {
      sameDestination = 'id' in folder ? 'id' in target.folder && folder.id === target.folder.id
        : !('id' in target.folder) && await folder.isSameEntry(target.folder);
    }
  } else if (old && target.provider !== 'folder') sameDestination = davScope(old) === davScope(target);
  const sameSchedule = previous && previous.schedule.frequency === schedule.frequency &&
    previous.schedule.time === schedule.time && previous.schedule.weekday === schedule.weekday;
  const config: CloudBackup = {
    ...plan,
    next: sameDestination && sameSchedule ? previous.next : nextRun(schedule, Date.now()),
    last: sameDestination ? previous?.last : undefined,
  };
  await db.settings.put({ id: 'cloud', value: config });
  if (!sameDestination && old?.provider === 'folder') await releaseFolder(old.folder);
  const credential = target.provider !== 'folder' && target.credential;
  for (const id of sessionPasswords.keys()) {
    if (!credential || !('session' in credential) || credential.session !== id) sessionPasswords.delete(id);
  }
  return config;
}

async function upload(config: CloudBackup, flush: () => Promise<void>): Promise<MessageKey | undefined> {
  try {
    await flush();
    const blob = await createBackup(config.roots ? new Set(config.roots) : null);
    const error = await sendBackup(config.target, blob);
    if (error) return `cloud.${error}`;
  } catch (error) {
    if (error instanceof BackupError) return error.code === 'error.removed' ? 'cloud.missing' : error.code;
    return 'cloud.failed';
  }
}

export type CloudAction = 'scheduled' | 'now' | 'save' | 'forget';
export async function cloudAction(action: CloudAction, flush: () => Promise<void>, plan?: BackupPlan) {
  // Web preview tabs can share a library. Re-read the due time under the lock
  // so a timer, a manual upload and a settings change never race one another.
  return navigator.locks.request('docnative-cloud', { ifAvailable: true }, async lock => {
    if (!lock) {
      if (action === 'scheduled') return;
      throw Error(t('cloud.busy'));
    }
    const previous = await loadCloud();
    if (action === 'forget') {
      await db.settings.delete('cloud');
      if (previous?.target.provider === 'folder') await releaseFolder(previous.target.folder);
      sessionPasswords.clear();
      return;
    }
    const now = Date.now();
    if (action === 'scheduled' && (!previous?.next || previous.next > now)) return;
    const config = plan ? await savePlan(previous, plan) : previous;
    if (!config || action === 'save') return;
    const failure = await upload(config, flush);
    const finished = Date.now();
    const next = action === 'scheduled' || (config.next && config.next <= finished && !failure)
      ? nextRun(config.schedule, finished) : config.next;
    await db.settings.put({ id: 'cloud', value: { ...config, next, failure, last: failure ? config.last : finished } });
    if (failure) throw Error(t(failure));
    return config.target.provider === 'folder' ? t('cloud.written') : t('cloud.uploaded');
  });
}
