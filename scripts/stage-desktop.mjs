import { appendFile, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const { name, productName, version, description, author, license, homepage, main } = require('../package.json');
const base = '.desktop/app';
const ocr = base + '/dist/ocr';

// Package only the renderer, the sandbox bridge and the files used at runtime.
// In particular, never copy the development tree or an Electron user profile.
await rm(base, { recursive: true, force: true });
await mkdir(base, { recursive: true });
await cp('dist', base + '/dist', { recursive: true });
await cp('LICENSE', base + '/LICENSE');
for (const file of ['main.cjs', 'preload.cjs', 'runtime.cjs', 'vision.cjs', 'backup.cjs']) {
  await cp('desktop/' + file, base + '/desktop/' + file);
}
for (const name of ['vision-api', 'webdav']) {
  const api = ts.transpileModule(await readFile('src/' + name + '.ts', 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  await writeFile(base + '/desktop/' + name + '.cjs', api.outputText);
}
await writeFile(base + '/package.json', JSON.stringify({
  name, productName, version, description, author, license, homepage, main,
}, null, 2));

const worker = path.dirname(require.resolve('tesseract.js/package.json'));
const core = path.dirname(require.resolve('tesseract.js-core', { paths: [worker] }));
await mkdir(ocr, { recursive: true });
await cp(path.join(worker, 'dist', 'worker.min.js'), ocr + '/worker.min.js');
await cp(path.join(core, 'tesseract-core-lstm.wasm.js'), ocr + '/tesseract-core-lstm.wasm.js');
for (const code of ['eng', 'chi_sim']) {
  const data = path.dirname(require.resolve('@tesseract.js-data/' + code));
  await cp(path.join(data, '4.0.0_best_int', code + '.traineddata.gz'), ocr + '/' + code + '.traineddata.gz');
}
const notices = base + '/dist/THIRD-PARTY-NOTICES.md';
await appendFile(notices, '\n\n## Tesseract.js, Tesseract.js Core and Tesseract language data\n\n' +
  'https://github.com/naptha/tesseract.js · https://github.com/tesseract-ocr/tessdata_fast\n\n' +
  await readFile(path.join(core, 'LICENSE'), 'utf8') + '\n' +
  await readFile(path.join(worker, 'dist/worker.min.js.LICENSE.txt'), 'utf8'));
for (const editor of ['slate', 'markdown', 'sheet', 'canvas', 'slides']) {
  await appendFile(notices, '\n\n## @smartdoca/' + editor + '\n\n' +
    await readFile('node_modules/@smartdoca/' + editor + '/LICENSE', 'utf8'));
}

await mkdir('.desktop/icons', { recursive: true });
const icon = new Resvg(await readFile('docs/images/icon.svg')).render();
await writeFile('.desktop/icons/icon.png', icon.asPng());
