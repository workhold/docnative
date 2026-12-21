// Shared by browser preview and Electron main. A saved password is scoped to
// one account and collection, including the path on multi-tenant DAV hosts.
export interface DavAccount { endpoint: string; username: string }
export type UploadFailure = 'endpoint' | 'auth' | 'network' | 'quota' | 'folder' | 'secret';

export function backupFilename() {
  const timestamp = new Date().toISOString().replace(/:/g, '-');
  return 'DocNative-' + timestamp + '-' + crypto.randomUUID() + '.docnative.gz';
}

export function collection({ endpoint, username }: DavAccount) {
  const url = new URL(endpoint);
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(loopback && url.protocol === 'http:')) ||
      url.username || url.password || url.href.includes('?') || url.href.includes('#') ||
      !username || username.length > 512 || /[:\r\n]/.test(username)) throw Error('endpoint');
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  return url.href;
}

export function davScope(account: DavAccount) {
  return JSON.stringify(['docnative-webdav', collection(account), account.username]);
}

export async function putBackup(account: DavAccount, secret: string, filename: string, body: Blob,
  signal: AbortSignal): Promise<UploadFailure | null> {
  let url;
  try { url = collection(account) + encodeURIComponent(filename); }
  catch { return 'endpoint'; }
  if (!secret || secret.length > 4096) return 'auth';
  const auth = new TextEncoder().encode(account.username + ':' + secret);
  try {
    const response = await fetch(url, {
      method: 'PUT', redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer', signal, body,
      headers: {
        Authorization: 'Basic ' + btoa(String.fromCharCode(...auth)),
        'Content-Type': 'application/gzip', 'If-None-Match': '*',
      },
    });
    await response.body?.cancel();
    if (response.status === 401 || response.status === 403) return 'auth';
    if (response.status === 413 || response.status === 507) return 'quota';
    if ([404, 405, 409].includes(response.status)) return 'endpoint';
    return [200, 201, 204].includes(response.status) ? null : 'network';
  } catch { return 'network'; }
}
