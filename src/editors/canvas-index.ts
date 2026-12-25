import type { CanvasValue } from '@smartdoca/canvas';
import { canvasSceneNodes } from '@smartdoca/canvas/model';
import { isLocalAsset } from '../assets';
import type { SearchPart } from '../model';

export function canvasParts(value: CanvasValue): SearchPart[] {
  const parts: SearchPart[] = [];
  for (const element of canvasSceneNodes(value.scene)) {
    // Older canvases also stored IDs and resource paths under data.
    const data = element.data ?? {};
    const elementId = typeof element.id === 'string' ? element.id : typeof data.id === 'string' ? data.id : undefined;
    if (elementId) {
      const target = { kind: 'object' as const, elementId };
      const text = typeof element.text === 'string' ? element.text : typeof data.text === 'string' ? data.text : '';
      const assetId = [element.url, element.path, data.path, data.resourcePath, data.assetId].find(isLocalAsset);
      if (text.trim() || assetId) parts.push({ text, label: assetId ? '@editor.canvasimage' : '@editor.object', target, assetId });
    }
  }
  return parts;
}
