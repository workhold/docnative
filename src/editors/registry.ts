import type { EditorKind } from '../model';
import type { EditorModule } from './types';

export const editorModules: Record<EditorKind, () => Promise<EditorModule>> = {
  rich: () => import('./rich'),
  markdown: () => import('./markdown'),
  sheet: () => import('./sheet'),
  canvas: () => import('./canvas'),
  slides: () => import('./slides'),
};
