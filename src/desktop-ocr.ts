import type { ImageSettings } from './model';
import { createWorker, OEM } from 'tesseract.js';

export async function desktopOcr(blob: Blob, languages: ImageSettings['languages'], signal: AbortSignal) {
  signal.throwIfAborted();
  const worker = await createWorker(languages, OEM.LSTM_ONLY, {
    workerPath: '/ocr/worker.min.js', corePath: '/ocr/tesseract-core-lstm.wasm.js',
    langPath: '/ocr', cacheMethod: 'none', workerBlobURL: false,
  });
  let abort: () => void = () => {};
  try {
    signal.throwIfAborted();
    const cancelled = new Promise<never>((_, reject) => {
      abort = () => reject(signal.reason);
      signal.addEventListener('abort', abort, { once: true });
    });
    const result = await Promise.race([worker.recognize(blob), cancelled]);
    return result.data.text.trim();
  } finally {
    signal.removeEventListener('abort', abort);
    await worker.terminate();
  }
}
