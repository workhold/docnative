import { execFile } from 'node:child_process';
import { mkdir, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import type { IncomingMessage, ServerResponse } from 'node:http';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const execute = promisify(execFile);
const project = (file: string) => fileURLToPath(new URL(file, import.meta.url));

function nativeOcr(): Plugin {
  const executable = project('./node_modules/.cache/docnative/ocr');
  const source = project('./scripts/ocr.swift');
  let provision: Promise<void> | undefined;

  function ensureOcr() {
    provision ??= (async () => {
      const [built, current] = await Promise.all([stat(executable).catch(() => null), stat(source)]);
      if (built && built.mtimeMs >= current.mtimeMs) return;
      await mkdir(project('./node_modules/.cache/docnative'), { recursive: true });
      await execute('xcrun', ['swiftc', source, '-o', executable], { timeout: 90_000 });
    })().catch(error => {
      provision = undefined;
      throw error;
    });
    return provision;
  }

  async function recognize(req: IncomingMessage, res: ServerResponse) {
    function send(status: number, body: unknown) {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(body));
    }
    if (req.method !== 'POST') return send(405, { error: '请使用 POST 请求' });
    if (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host) {
      return send(403, { error: '仅支持从本机工作区识别图片' });
    }
    if (process.platform !== 'darwin') return send(501, { error: '系统 OCR 需要 macOS，可在设置中使用本机视觉模型' });
    const limit = 24 * 1024 * 1024;
    if (Number(req.headers['content-length']) > limit) return send(413, { error: '图片超过 24 MB' });
    const chunks: Buffer[] = [];
    let size = 0;
    try {
      let overLimit = false;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > limit) { overLimit = true; chunks.length = 0; }
        if (!overLimit) chunks.push(chunk);
      }
      if (overLimit) return send(413, { error: '图片超过 24 MB' });
      if (!size) return send(400, { error: '请选择图片' });
      await ensureOcr();
      const lang = new URL(req.url ?? '/', 'http://127.0.0.1').searchParams.get('lang') === 'eng' ? 'eng' : 'chi_sim+eng';
      const result = await new Promise<string>((resolve, reject) => {
        const child = execFile(executable, [lang], { timeout: 45_000, maxBuffer: 512 * 1024 },
          (error, stdout) => error ? reject(error) : resolve(stdout));
        child.stdin?.on('error', reject);
        child.stdin?.end(Buffer.concat(chunks));
      });
      send(200, JSON.parse(result));
    } catch {
      send(500, { error: '本机 OCR 无法完成识别，请检查图片格式和 macOS 命令行工具' });
    }
  }

  return {
    name: 'docnative-native-ocr',
    configureServer(server) {
      server.middlewares.use('/docnative/ocr', (req, res) => { void recognize(req, res); });
    },
    configurePreviewServer(server) {
      server.middlewares.use('/docnative/ocr', (req, res) => { void recognize(req, res); });
    },
  };
}

function prismLanguageModules(): Plugin {
  return {
    name: 'docnative-prism-language-modules',
    enforce: 'pre',
    transform(code, id) {
      const path = id.split('?')[0].replaceAll('\\', '/');
      if (!/\/prismjs\/(?:components|plugins)\//.test(path) || /\/prism-core(?:\.min)?\.js$/.test(path)) return;
      if (/\bPrism\b/.test(code) && !/import\s+Prism\s+from\s+['"]prismjs['"]/.test(code)) {
        // Bind the shared Prism instance before a classic language script runs as an ESM chunk.
        return `import Prism from 'prismjs';\n${code}`;
      }
    },
  };
}

export default defineConfig({
  build: { license: { fileName: 'THIRD-PARTY-NOTICES.md' } },
  plugins: [react(), prismLanguageModules(), nativeOcr()],
  resolve: { dedupe: ['react', 'react-dom', 'slate', 'slate-react', 'yjs', '@codemirror/state', '@codemirror/view'] },
});
