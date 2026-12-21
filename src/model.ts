import { t } from './i18n';
import type { RemoteModel, VisionCredential } from './vision-api';
import type { CanvasEditorRef, CanvasValue } from '@smartdoca/canvas';
import type { MarkdownTextAnchor } from '@smartdoca/markdown';
import type { SpreadsheetEditorHandle } from '@smartdoca/sheet';
import type { ExlsxRecoveryBundle } from '@smartdoca/sheet/yjs';
import type { CommentAnchor as RichAnchor } from '@smartdoca/slate/yjs';
import type { CommentAnchor as SlideAnchor } from '@smartdoca/slides';

export type RichAnnotationPart = RichAnchor | { kind: 'block'; blockId: string; quote: string };
export type RichAnnotationAnchor = RichAnchor | { parts: RichAnnotationPart[] };

export const editorKinds = ['rich', 'markdown', 'sheet', 'canvas', 'slides'] as const;
export type EditorKind = typeof editorKinds[number];

export const typeLabel = (kind: EditorKind) => ({
  rich: t('common.rich'), markdown: 'Markdown', sheet: t('common.sheet'), canvas: t('common.canvas'), slides: t('common.slides'),
})[kind];

export interface DocumentNode {
  // id is the local tree key. uuid follows the document across libraries.
  id: string;
  uuid: string;
  parentId: string | null;
  order: number;
  kind: EditorKind;
  title: string;
  createdAt: number;
  updatedAt: number;
  starredAt: number;
  trash?: { rootId: string; at: number };
}

export function isDocumentUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
}

export function documentUuid(id: string) {
  return isDocumentUuid(id) ? id : crypto.randomUUID();
}

export type Anchor =
  | { kind: 'rich'; value: RichAnnotationAnchor }
  | { kind: 'markdown'; value: MarkdownTextAnchor }
  | { kind: 'sheet'; value: NonNullable<ReturnType<SpreadsheetEditorHandle['captureCommentAnchor']>> }
  | { kind: 'canvas'; value: NonNullable<ReturnType<CanvasEditorRef['captureAnchor']>> }
  | { kind: 'slides'; value: SlideAnchor };

export type SearchTarget =
  | { kind: 'block'; blockId: string }
  | { kind: 'source'; from: number; to: number }
  | { kind: 'cell'; sheetId: string; row: number; column: number }
  | { kind: 'object'; elementId: string }
  | { kind: 'slide-object'; slideId: string; elementId: string };

export interface SearchPart {
  text: string;
  label: string;
  target?: SearchTarget;
  assetId?: string;
}

export type DocumentState =
  | { kind: 'rich' | 'markdown'; checkpoint: Uint8Array; firstLineTitle?: boolean }
  | { kind: 'slides'; checkpoint: Uint8Array }
  | { kind: 'sheet'; bundle: ExlsxRecoveryBundle }
  | { kind: 'canvas'; value: CanvasValue };

export interface ContentRecord {
  id: string;
  revision: number;
  state: DocumentState;
  parts: SearchPart[];
}

export interface AnnotationTarget { anchor: Anchor; quote: string }
export interface Annotation extends AnnotationTarget {
  id: string;
  docId: string;
  body: string;
  createdAt: number;
  updatedAt: number;
  resolvedAt?: number;
}

export type ImageProvider = 'ocr' | 'vision' | 'both' | 'remote' | 'remote-both';
export type RemoteSettings = RemoteModel & { credential?: VisionCredential };
export function usesRemote(provider: ImageProvider) {
  return provider === 'remote' || provider === 'remote-both';
}
export function usesOcr(provider: ImageProvider) {
  return provider === 'ocr' || provider === 'both' || provider === 'remote-both';
}
export interface ImageSettings {
  provider: ImageProvider;
  languages: 'chi_sim+eng' | 'eng';
  endpoint: string;
  model: string;
  remote?: RemoteSettings;
}

export const defaultImageSettings: ImageSettings = {
  provider: 'ocr', languages: 'chi_sim+eng', endpoint: 'http://127.0.0.1:11434', model: '',
};

export interface Recognition {
  key: string;
  text?: string;
  description?: string;
  error?: string;
}

export interface AssetRecord {
  id: string;
  blob: Blob;
  name: string;
  mimeType: string;
  recognition?: Recognition;
}

export interface EditorFindSession {
  total: number;
  step(direction: 1 | -1): number;
  replace(text: string): boolean | Promise<boolean>;
  replaceAll(text: string): number | Promise<number>;
  dispose?(): void;
}

export interface EditorDownload {
  label: string;
  run(): Promise<{ blob: Blob; filename: string; warnings?: readonly { message: string }[] }>;
}

export interface EditorPort {
  rename?(title: string): void;
  capture(): AnnotationTarget | null;
  reveal(anchor: Anchor): boolean | Promise<boolean>;
  find(target: SearchTarget, query: string): boolean | Promise<boolean>;
  searchText?(text: string, matchCase: boolean): EditorFindSession | null | Promise<EditorFindSession | null>;
  downloads?: EditorDownload[];
  present?(): void;
  flush?(): void | Promise<void>;
}

export function byTreeOrder(a: DocumentNode, b: DocumentNode) {
  return a.order - b.order || a.createdAt - b.createdAt || a.id.localeCompare(b.id);
}

export function documentPath(nodes: ReadonlyMap<string, DocumentNode>, id: string) {
  const path: DocumentNode[] = [];
  const seen = new Set<string>();
  let cursor = nodes.get(id);
  while (cursor && !seen.has(cursor.id)) {
    path.unshift(cursor);
    seen.add(cursor.id);
    cursor = cursor.parentId === null ? undefined : nodes.get(cursor.parentId);
  }
  return path;
}
