// Shared by the browser and Electron main process. Only image recognition can
// cross the desktop bridge. The renderer cannot choose arbitrary fetch options.
export type RemoteProtocol = 'openai' | 'ollama';
export interface RemoteTarget { protocol: RemoteProtocol; endpoint: string }
export interface RemoteModel extends RemoteTarget { model: string }
export interface VisionCredential { storage: 'sealed' | 'session'; token: string }
export interface VisionRequest extends RemoteModel { image: string; secret?: string; sealed?: string }
export type VisionFailure = 'endpoint' | 'model' | 'secret' | 'response' | 'network' | 'auth' | 'busy';
export type VisionReply = { description: string } | { failure: VisionFailure };
export const prompt = 'Describe the subject and scene briefly for local search. Transcribe all legible text in its original language.';

function privateHost(host: string) {
  return host === 'localhost' || host === '[::1]' || host.endsWith('.local') ||
    /^(?:127|10|192\.168|172\.(?:1[6-9]|2\d|3[01]))\./.test(host) && /^\d+\.\d+\.\d+\.\d+$/.test(host);
}

export function visionEndpoint({ protocol, endpoint }: RemoteTarget) {
  if (protocol !== 'openai' && protocol !== 'ollama') throw Error('endpoint');
  const url = new URL(endpoint.trim());
  if (url.username || url.password || url.href.includes('?') || url.href.includes('#') ||
    (url.protocol !== 'https:' && !(url.protocol === 'http:' && privateHost(url.hostname)))) throw Error('endpoint');
  const path = url.pathname.replace(/\/+$/, '');
  if (protocol === 'openai') {
    url.pathname = path.endsWith('/chat/completions') ? path : (path || '/v1') + '/chat/completions';
  } else {
    url.pathname = path.endsWith('/api/chat') ? path : path.endsWith('/api') ? path + '/chat' : path + '/api/chat';
  }
  return url.href;
}

export function validateTarget(target: RemoteTarget, withSecret: boolean) {
  const url = new URL(visionEndpoint(target));
  if (withSecret && url.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    throw Error('secret');
  }
  return url.href;
}

export function credentialScope(target: RemoteTarget) {
  return JSON.stringify([target.protocol, validateTarget(target, true)]);
}

export async function requestDescription(request: VisionRequest, signal: AbortSignal): Promise<VisionReply> {
  const { protocol, model, image, secret } = request;
  let url;
  try { url = validateTarget(request, !!secret); } catch { return { failure: 'endpoint' }; }
  if (typeof model !== 'string' || !model.trim() || model.length > 512) return { failure: 'model' };
  if (typeof image !== 'string' || !image.length || image.length > 12 * 1024 * 1024 || /[^a-zA-Z0-9+/=]/.test(image)) {
    return { failure: 'response' };
  }
  if (secret && (typeof secret !== 'string' || /[\r\n]/.test(secret))) return { failure: 'secret' };
  const openAI = protocol === 'openai';
  const message = openAI
    ? { role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + image } }] }
    : { role: 'user', content: prompt, images: [image] };
  try {
    const response = await fetch(url, {
      method: 'POST', redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer', signal,
      headers: { 'Content-Type': 'application/json', ...(secret ? { Authorization: 'Bearer ' + secret } : {}) },
      body: JSON.stringify({ model: model.trim(), stream: false, messages: [message],
        ...(!openAI ? { options: { num_predict: 320 } } : {}) }),
    });
    if (response.status === 401 || response.status === 403) return { failure: 'auth' };
    if (response.status === 429) return { failure: 'busy' };
    if (!response.ok) return { failure: 'response' };
    const reader = response.body?.getReader();
    if (!reader) return { failure: 'response' };
    let raw = '';
    const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      raw += decoder.decode(value, { stream: true });
      if (raw.length > 1024 * 1024) {
        await reader.cancel();
        return { failure: 'response' };
      }
    }
    const data = JSON.parse(raw + decoder.decode());
    const text = openAI ? data?.choices?.[0]?.message?.content : data?.message?.content;
    if (typeof text !== 'string' || !text.trim()) return { failure: 'response' };
    return { description: text.trim().slice(0, 16000) };
  } catch (error) {
    return { failure: error instanceof SyntaxError ? 'response' : 'network' };
  }
}
