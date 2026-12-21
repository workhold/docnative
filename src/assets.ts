import { t } from './i18n';
import { db } from './db';
import type { AssetRecord, SearchPart } from './model';

const assetPattern = /^docnative\/assets\/[a-f0-9]{64}$/;

export function isLocalAsset(id: unknown): id is string {
  return typeof id === 'string' && assetPattern.test(id);
}

export async function assetIdFor(blob: Blob) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
  return 'docnative/assets/' + Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
}

export class AssetClient {
  private urls = new Map<string, string>();
  private closed = false;

  private addUrl(id: string, blob: Blob) {
    if (this.closed) return '';
    const existing = this.urls.get(id);
    if (existing) return existing;
    const url = URL.createObjectURL(blob);
    this.urls.set(id, url);
    return url;
  }

  async upload(blob: Blob, options: { name?: string; signal?: AbortSignal } = {}) {
    options.signal?.throwIfAborted();
    const id = await assetIdFor(blob);
    const name = options.name || (blob instanceof File && blob.name) || t('toolbar.attachment');
    const mimeType = blob.type || 'application/octet-stream';
    options.signal?.throwIfAborted();
    await db.transaction('rw', db.assets, async () => {
      if (!(await db.assets.get(id))) await db.assets.add({ id, blob, name, mimeType });
    });
    options.signal?.throwIfAborted();
    this.addUrl(id, blob);
    return { id, path: id, name, mimeType, size: blob.size };
  }

  getUrl = async (id: string): Promise<string> => {
    const cached = this.peekUrl(id);
    if (cached) return cached;
    if (!isLocalAsset(id)) return '';
    const asset = await db.assets.get(id);
    return asset ? this.addUrl(id, asset.blob) : '';
  };

  peekUrl = (id: string): string => this.urls.get(id) ?? '';

  async preload(parts: SearchPart[]) {
    const ids = new Set(parts.flatMap(part => part.assetId ? [part.assetId] : []));
    await Promise.all([...ids].map(this.getUrl));
  }

  dispose() {
    this.closed = true;
    for (const url of this.urls.values()) URL.revokeObjectURL(url);
    this.urls.clear();
  }
}

export function readAsset(id: string): Promise<AssetRecord | undefined> {
  return db.assets.get(id);
}

export async function assetBlob(id: string): Promise<Blob> {
  const asset = await readAsset(id);
  if (!asset) throw new Error(t('error.file'));
  return asset.blob;
}

export async function assetDataUrl(id: string): Promise<string> {
  const blob = await assetBlob(id);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error(t('error.read')));
    reader.readAsDataURL(blob);
  });
}
