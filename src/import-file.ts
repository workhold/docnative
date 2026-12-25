import { lineTitle } from './title';
import { assetIdFor } from './assets';
import { createNode, db, initializeContent } from './db';
import { languageTag, t } from './i18n';
import type { AssetRecord, DocumentState, EditorKind, SearchPart } from './model';

export const formats = {
  rich: '.docx,.md,.markdown,.pdf',
  markdown: '.md,.markdown,.pdf',
  sheet: '.xlsx',
  canvas: '.png,.jpg,.jpeg,.webp,.svg',
  slides: '.pptx',
} satisfies Record<EditorKind, string>;

async function rasterize(blob: Blob, width: number, height: number) {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')!.drawImage(image, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(result =>
      result ? resolve(result) : reject(new Error(t('error.read'))), 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}

export async function importFile(parentId: string | null, kind: EditorKind, title: string, file: File, customName = false) {
  const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
  if (!formats[kind].split(',').includes(extension)) throw new Error(t('error.format'));
  const id = crypto.randomUUID();
  const assets = new Map<string, AssetRecord>();
  const warnings: { message: string }[] = [];
  async function stage(blob: Blob, name: string) {
    const id = await assetIdFor(blob);
    assets.set(id, { id, blob, name, mimeType: blob.type || 'application/octet-stream' });
    return id;
  }
  async function commit(state: DocumentState, parts: SearchPart[], name = title) {
    // Parse and digest before starting IndexedDB work. Publish the node and its assets together.
    const node = await db.transaction('rw', db.nodes, db.assets, db.contents, db.searchIndex, db.annotations, async () => {
      const node = await createNode(parentId, kind, name, id);
      for (const asset of assets.values()) if (!await db.assets.get(asset.id)) await db.assets.add(asset);
      await initializeContent(id, state, parts);
      return node;
    });
    return { node, warnings };
  }

  if (kind === 'sheet') {
    const { xlsxToSnapshot } = await import('@smartdoca/sheet/xlsx');
    const { createExlsxBaseline } = await import('@smartdoca/sheet/yjs');
    const { sheetParts } = await import('./editors/sheet');
    const result = await xlsxToSnapshot(file, id, { fileName: file.name,
      limits: { maxRows: 1_048_576, maxColumns: 16_384, maxAxisEntries: 1_064_960 } });
    warnings.push(...result.warnings);
    const bundle = await createExlsxBaseline(result.snapshot, id);
    return commit({ kind, bundle }, sheetParts(result.snapshot));
  }
  if (kind === 'canvas') {
    const { parseCanvasFile, createCanvasImportValue } = await import('@smartdoca/canvas/io');
    const { canvasParts } = await import('./editors/canvas-index');
    const parsed = await parseCanvasFile(file, { filename: file.name });
    const paths: Record<string, string> = {};
    for (const resource of parsed.resources) {
      const svg = resource.mimeType === 'image/svg+xml';
      const blob = svg ? await rasterize(resource.blob, resource.width, resource.height) : resource.blob;
      paths[resource.id] = await stage(blob, svg ? file.name.replace(/\.svg$/i, '.png') : file.name);
    }
    warnings.push(...parsed.warnings);
    const value = createCanvasImportValue(parsed, paths);
    return commit({ kind, value }, canvasParts(value));
  }

  const Y = await import('yjs');
  if (kind === 'slides') {
    const { importPptx, validatePptxFile } = await import('@smartdoca/slides/pptx');
    const { createYDocument } = await import('@smartdoca/slides/core');
    const { slideParts } = await import('./editors/slide-index');
    validatePptxFile(file);
    const result = await importPptx(await file.arrayBuffer());
    warnings.push(...result.warnings);
    const value = { ...result.document, id, title, assets: {} };
    const mapping = new Map<string, string>();
    for (const asset of result.assets) {
      mapping.set(asset.id, await stage(new Blob([new Uint8Array(asset.bytes)], { type: asset.mime }), asset.name));
    }
    for (const slide of Object.values(value.slides)) {
      for (const element of Object.values(slide.elements)) {
        if (element.type === 'image') element.assetId = mapping.get(element.assetId) ?? '';
      }
    }
    const doc = createYDocument(value);
    try { return commit({ kind, checkpoint: Y.encodeStateAsUpdate(doc) }, slideParts(value)); }
    finally { doc.destroy(); }
  }

  let pdfText: string | undefined;
  const pdfAssets = new Map<string, string>();
  if (extension === '.pdf') {
    const { importPdfFile } = await import('@smartdoca/markdown');
    const pdf = await importPdfFile(file, { locale: languageTag() });
    warnings.push(...pdf.warnings);
    pdfText = pdf.markdown;
    for (const resource of pdf.resources) {
      const path = await stage(new Blob([new Uint8Array(resource.bytes)], { type: resource.mimeType }), resource.filename);
      pdfAssets.set(resource.key, path);
      if (kind === 'markdown') pdfText = pdfText.replaceAll(resource.key, path);
    }
  }
  if (kind === 'markdown') {
    const { importMarkdownFile, initializeMarkdownDocument, encodeMarkdownCheckpoint } = await import('@smartdoca/markdown');
    const { markdownParts } = await import('./editors/markdown');
    let text = pdfText;
    if (text === undefined) {
      const result = await importMarkdownFile(file, { locale: languageTag() });
      if (!result.ok) throw new Error(result.error.message);
      warnings.push(...result.warnings);
      text = result.markdown;
    }
    const doc = new Y.Doc();
    try {
      if (customName && lineTitle(kind, text) !== title) text = '# ' + title + '\n' + text;
      initializeMarkdownDocument(doc, text);
      return commit({ kind, firstLineTitle: true, checkpoint: encodeMarkdownCheckpoint(doc) }, markdownParts(text), lineTitle(kind, text));
    } finally { doc.destroy(); }
  }

  const { importDocument } = await import('@smartdoca/slate/conversion');
  const { YjsDocument } = await import('@smartdoca/slate/yjs');
  const { richTitle, titleBlock } = await import('./editors/rich-title');
  const { richParts } = await import('./editors/rich-index');
  const result = await importDocument(pdfText ?? file, {
    filename: pdfText === undefined ? file.name : 'document.md',
    resources: {
      signal: new AbortController().signal,
      async importResource(resource) {
        const path = pdfAssets.get(resource.path ?? resource.url ?? '');
        if (path) return { path };
        if (!resource.bytes) throw new Error(t('error.file'));
        return { path: await stage(new Blob([new Uint8Array(resource.bytes)], { type: resource.mimeType }), resource.filename) };
      },
    },
  });
  warnings.push(...result.warnings);
  const doc = new Y.Doc();
  const runtime = new YjsDocument(doc);
  try {
    const value = result.initialValue;
    const first = value[0];
    if (!first || !('type' in first) || first.type !== 'paragraph' || (customName && richTitle(value) !== title)) {
      value.unshift(titleBlock(title));
    } else first.title = 'h1';
    runtime.initialize(value);
    return commit({ kind, firstLineTitle: true, checkpoint: Y.encodeStateAsUpdate(doc) }, richParts(runtime.getValue()), richTitle(value));
  } finally {
    runtime.destroy();
    doc.destroy();
  }
}
