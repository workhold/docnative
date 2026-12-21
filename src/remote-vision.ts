import { t } from './i18n';
import type { RemoteSettings } from './model';
import { credentialScope, requestDescription, validateTarget, type RemoteModel, type VisionCredential, type VisionRequest } from './vision-api';

const sessionKeys = new Map<string, { scope: string; secret: string }>();

export function keyExpired(key?: VisionCredential) {
  return key?.storage === 'session' && !sessionKeys.has(key.token);
}

export function validateRemote(remote: RemoteModel, needsKey: boolean) {
  if (!remote.model.trim() || remote.model.trim().length > 512) throw Error(t('remote.modelerror'));
  try { return validateTarget(remote, needsKey); }
  catch (error) {
    throw Error(t(error instanceof Error && error.message === 'secret' ? 'remote.https' : 'remote.endpointinvalid'));
  }
}

export async function protectKey(remote: RemoteModel, secret: string): Promise<VisionCredential> {
  const target = { protocol: remote.protocol, endpoint: remote.endpoint };
  const token = await window.docnative?.protectVisionKey(target, secret);
  if (token) return { storage: 'sealed', token };
  const id = crypto.randomUUID();
  sessionKeys.set(id, { scope: credentialScope(target), secret });
  return { storage: 'session', token: id };
}

export function forgetSessionKey(credential?: VisionCredential) {
  if (credential?.storage === 'session') sessionKeys.delete(credential.token);
}

export async function remoteVision(remote: RemoteSettings, image: string, signal: AbortSignal, testSecret?: string) {
  const { protocol, endpoint, model, credential } = remote;
  validateRemote(remote, !!(testSecret || credential));
  const request: VisionRequest = { protocol, endpoint, model, image };
  const desktop = window.docnative;
  if (testSecret) request.secret = testSecret;
  else if (credential?.storage === 'sealed') {
    if (!desktop) throw Error(t('remote.secret'));
    request.sealed = credential.token;
  } else if (credential) {
    const stored = sessionKeys.get(credential.token);
    if (!stored || stored.scope !== credentialScope(remote)) throw Error(t('remote.secret'));
    request.secret = stored.secret;
  }
  signal.throwIfAborted();
  const id = crypto.randomUUID();
  const cancel = () => desktop?.cancelVision(id);
  signal.addEventListener('abort', cancel, { once: true });
  try {
    const result = await (desktop ? desktop.describeImage(id, request) : requestDescription(request, signal));
    signal.throwIfAborted();
    if ('failure' in result) {
      const labels = {
        auth: 'remote.auth', endpoint: 'remote.endpointinvalid', model: 'remote.modelerror',
        response: 'remote.response', secret: 'remote.secret', network: 'remote.network', busy: 'remote.busy',
      } as const;
      throw Error(t(labels[result.failure]));
    }
    return result.description;
  } finally {
    signal.removeEventListener('abort', cancel);
  }
}

export function testImage() {
  const canvas = document.createElement('canvas');
  canvas.width = 180;
  canvas.height = 96;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, 180, 96);
  context.fillStyle = '#25644c';
  context.fillRect(20, 22, 50, 50);
  context.fillStyle = '#243129';
  context.font = '22px sans-serif';
  context.fillText('TEST', 88, 55);
  return canvas.toDataURL('image/jpeg').split(',')[1];
}
