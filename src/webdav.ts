// Shared by browser preview and Electron main. A saved password is scoped to
// one account and collection, including the path on multi-tenant DAV hosts.
export interface DavAccount { endpoint: string; username: string }
export type UploadFailure = 'endpoint' | 'auth' | 'network' | 'quota' | 'folder' | 'secret';

export function backupFilename() {
  const timestamp = new Date().toISOString().replace(/:/g, '-');
  return 'DocNative-' + timestamp + '-' + crypto.randomUUID() + '.docnative.gz';
}

// History only reads files named by the local or cloud backup writer.
export function backupTime(filename: string) {
  const match = /^DocNative-(\d{4}-\d\d-\d\dT\d\d)-(\d\d)-(\d\d)(?:\.(\d{3})Z-[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12})?\.docnative\.gz$/.exec(filename);
  return match ? Date.parse(match[1] + ':' + match[2] + ':' + match[3] + '.' + (match[4] ?? '000') + 'Z') : NaN;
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

function davOptions(account: DavAccount, secret: string, signal: AbortSignal) {
  if (!secret || secret.length > 4096) throw Error('auth');
  const auth = new TextEncoder().encode(account.username + ':' + secret);
  return {
    redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer', signal,
    headers: { Authorization: 'Basic ' + btoa(String.fromCharCode(...auth)) },
  } as const;
}

export async function readDav(account: DavAccount, secret: string, filename: string | null, signal: AbortSignal) {
  const base = collection(account);
  const options = davOptions(account, secret, signal);
  if (filename !== null && !Number.isFinite(backupTime(filename))) throw Error('network');
  const response = filename === null ? await fetch(base, {
    ...options, method: 'PROPFIND',
    headers: { ...options.headers, Depth: '1', 'Content-Type': 'application/xml; charset=utf-8' },
    body: '<propfind xmlns="DAV:"><prop><resourcetype/></prop></propfind>',
  }) : await fetch(base + encodeURIComponent(filename), options);
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw Error(response.status === 401 || response.status === 403 ? 'auth' : 'network');
  }
  return response.body;
}

export async function listDav(account: DavAccount, secret: string, signal: AbortSignal) {
  const reader = (await readDav(account, secret, null, signal)).getReader();
  const decoder = new TextDecoder();
  let xml = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return { xml: xml + decoder.decode() };
      xml += decoder.decode(value, { stream: true });
      if (xml.length > 16 * 1024 ** 2) throw Error('network');
    }
  } finally { await reader.cancel().catch(() => {}); }
}

export function davFilenames(account: DavAccount, xml: string) {
  if (/<!DOCTYPE/i.test(xml)) throw Error('network');
  const dom = new DOMParser().parseFromString(xml, 'application/xml');
  if (dom.documentElement.localName !== 'multistatus') throw Error('network');
  const base = new URL(collection(account));
  const names: string[] = [];
  for (const href of dom.getElementsByTagNameNS('*', 'href')) {
    try {
      const url = new URL(href.textContent?.trim() ?? '', base);
      if (url.origin !== base.origin || url.search || url.hash) continue;
      const pathname = decodeURIComponent(url.pathname);
      const directory = decodeURIComponent(base.pathname);
      if (!pathname.startsWith(directory)) continue;
      const name = pathname.slice(directory.length);
      if (Number.isFinite(backupTime(name))) names.push(name);
    } catch { /* Ignore malformed entries and never fetch a server-supplied URL. */ }
  }
  return names;
}

export async function putBackup(account: DavAccount, secret: string, filename: string, body: Blob,
  signal: AbortSignal): Promise<UploadFailure | null> {
  let url;
  try { url = collection(account) + encodeURIComponent(filename); }
  catch { return 'endpoint'; }
  if (!secret || secret.length > 4096) return 'auth';
  try {
    const options = davOptions(account, secret, signal);
    const response = await fetch(url, {
      ...options, method: 'PUT', body,
      headers: {
        ...options.headers,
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
