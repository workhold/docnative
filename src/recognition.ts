import { t } from './i18n';
import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, loadImageSettings } from './db';
import { usesOcr, usesRemote, type AssetRecord, type ImageSettings, type Recognition } from './model';
import { remoteVision } from './remote-vision';
import { prompt } from './vision-api';
import { recognitionKey } from './search';

export function modelEndpoint(value: string) {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || !['localhost', '127.0.0.1'].includes(url.hostname) ||
      url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new Error(t('error.ollama'));
  }
  return url.origin;
}

async function chunksAsBase64(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',', 2)[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function reducedImage(blob: Blob) {
  const image = await createImageBitmap(blob);
  try {
    const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error(t('error.image'));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.86).split(',', 2)[1];
  } finally { image.close(); }
}

async function runOcr(asset: AssetRecord, settings: ImageSettings, signal: AbortSignal) {
  if (window.docnative) {
    const { desktopOcr } = await import('./desktop-ocr');
    return desktopOcr(asset.blob, settings.languages, signal);
  }
  const response = await fetch(`/docnative/ocr?lang=${encodeURIComponent(settings.languages)}`, {
    method: 'POST', body: asset.blob, signal, headers: { 'Content-Type': asset.mimeType }, redirect: 'error',
  });
  const result = await response.json() as { text?: string; error?: string };
  if (!response.ok) throw new Error(t('error.ocr'));
  return result.text?.trim() ?? '';
}

async function runVision(asset: AssetRecord, settings: ImageSettings, signal: AbortSignal) {
  if (usesRemote(settings.provider)) {
    if (!settings.remote) throw Error(t('remote.endpointinvalid'));
    // Re-encode pixels locally. Never send the source file or its metadata.
    const image = await reducedImage(asset.blob);
    signal.throwIfAborted();
    return remoteVision(settings.remote, image, signal);
  }
  const endpoint = modelEndpoint(settings.endpoint);
  const model = settings.model.trim();
  if (!model || /(?:[-:]cloud)(?:$|[:/])/i.test(model)) throw new Error(t('error.model'));
  const post = (path: string, body: unknown) => fetch(endpoint + path, {
    method: 'POST', signal, headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body), credentials: 'omit', redirect: 'error',
  });
  const checked = await post('/api/show', { model });
  if (!checked.ok) throw new Error(t('error.model'));
  const metadata = await checked.json() as { remote_model?: string; remote_host?: string; capabilities?: string[] };
  if (metadata.remote_model || metadata.remote_host || (metadata.capabilities && !metadata.capabilities.includes('vision'))) {
    throw new Error(t('error.model'));
  }
  const image = await reducedImage(asset.blob).catch(() => chunksAsBase64(asset.blob));
  const response = await post('/api/chat', {
    model, stream: false, options: { num_predict: 320 },
    messages: [{ role: 'user', content: prompt, images: [image] }],
  });
  if (!response.ok) throw new Error(t('error.vision'));
  const result = await response.json() as { message?: { content?: string } };
  return result.message?.content?.trim() ?? '';
}

async function recognize(asset: AssetRecord, settings: ImageSettings, key: string, signal: AbortSignal) {
  const result: Recognition = { key };
  const tasks = [
    ...(usesOcr(settings.provider) ? [['text', runOcr(asset, settings, signal)] as const] : []),
    ...(settings.provider === 'ocr' ? [] : [['description', runVision(asset, settings, signal)] as const]),
  ];
  const outcomes = await Promise.allSettled(tasks.map(([, task]) => task));
  for (const [index, outcome] of outcomes.entries()) {
    if (outcome.status === 'fulfilled') result[tasks[index][0]] = outcome.value;
    else result.error = [result.error, outcome.reason instanceof Error ? outcome.reason.message : t('state.retry')].filter(Boolean).join(' · ');
  }
  return result;
}

export async function recognitionImages(remote: boolean) {
  if (!remote) return db.assets.where('mimeType').startsWith('image/').toArray();
  const active = new Set((await db.nodes.toArray()).filter(item => !item.trash).map(item => item.id));
  const ids = new Set<string>();
  for (const record of await db.searchIndex.toArray()) {
    if (!active.has(record.id)) continue;
    for (const part of record.parts) if (part.assetId) ids.add(part.assetId);
  }
  const assets = await db.assets.bulkGet([...ids]);
  return assets.filter((item): item is AssetRecord => !!item?.mimeType.startsWith('image/'));
}

export function useImageRecognition(settings: ImageSettings) {
  const key = recognitionKey(settings);
  const credential = usesRemote(settings.provider) ? settings.remote?.credential : undefined;
  const queued = useLiveQuery(async () => {
    const stored = await loadImageSettings();
    if (recognitionKey(stored) !== key) return null;
    const images = await recognitionImages(usesRemote(settings.provider));
    return {
      key,
      next: images.find(asset => asset.recognition?.key !== key),
      pending: images.filter(asset => asset.recognition?.key !== key).length,
      failed: images.filter(asset => asset.recognition?.key === key && asset.recognition.error),
    };
  }, [key]);
  const next = queued?.key === key ? queued.next : undefined;
  useEffect(() => {
    if (!next) return;
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(120_000)]);
    void recognize(next, settings, key, signal).then(result => {
      if (!controller.signal.aborted) return db.transaction('rw', db.assets, db.settings, async () => {
        if (!controller.signal.aborted && recognitionKey(await loadImageSettings()) === key) {
          await db.assets.update(next.id, { recognition: result });
        }
      });
    }).catch(error => console.error('Failed to save image index', error));
    return () => controller.abort();
  }, [next?.id, key, credential?.token]);
  return { pending: queued?.pending ?? 0, failed: queued?.failed ?? [] };
}
