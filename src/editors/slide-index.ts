import { readDocument, slideIndex, type PresentationDocument } from '@smartdoca/slides/core';
import * as Y from 'yjs';
import { isLocalAsset } from '../assets';
import type { SearchPart } from '../model';

export function slideParts(doc: PresentationDocument): SearchPart[] {
  const parts: SearchPart[] = [];
  for (const { target, page, value } of slideIndex(doc).values()) {
    const { slideId, elementId } = target;
    if (!elementId) continue;
    const element = doc.slides[slideId].elements[elementId];
    let text = value;
    // Shape types and stroke colors in the comparison index aren't document text.
    if (element.type === 'shape' || element.type === 'line') text = element.name ?? '';
    if (element.type === 'table' || element.type === 'chart') {
      text = [element.name, value].filter(Boolean).join('\n');
    }
    const assetId = element.type === 'image' && isLocalAsset(element.assetId) ? element.assetId : undefined;
    if (text.trim() || assetId) parts.push({
      text, assetId, label: '@slide:' + page, target: { kind: 'slide-object', slideId, elementId },
    });
  }
  return parts;
}

export function storedSlideParts(checkpoint: Uint8Array) {
  const doc = new Y.Doc();
  try {
    Y.applyUpdate(doc, checkpoint);
    return slideParts(readDocument(doc));
  } finally { doc.destroy(); }
}
