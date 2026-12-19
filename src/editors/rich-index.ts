import type { EditorValue, MindMapNode, RichElement } from '@smartdoca/slate';
import { YjsDocument } from '@smartdoca/slate/yjs';
import { Element, Node } from 'slate';
import * as Y from 'yjs';
import { isLocalAsset } from '../assets';
import { db } from '../db';
import type { SearchPart } from '../model';

function mindMapText(node: MindMapNode): string {
  return [node.topic, ...(node.children ?? []).map(mindMapText)].join(' ');
}

export function richParts(value: EditorValue): SearchPart[] {
  const parts: SearchPart[] = [];
  const root: RichElement = { id: 'projection-root', type: 'paragraph', children: value };
  for (const [element] of Node.elements(root)) {
    if (element === root || !Element.isElement(element)) continue;
    const block = element as RichElement;
    const target = { kind: 'block' as const, blockId: block.id };
    if (block.type === 'image' && isLocalAsset(block.path)) {
      parts.push({ text: block.caption || block.alt || '', label: '@common.image', target, assetId: block.path });
    } else {
      let text: string;
      let label: string;
      switch (block.type) {
        case 'paragraph': text = Node.string(block); label = block.title ? '@editor.heading' : '@toolbar.paragraph'; break;
        case 'code-block': text = block.code || Node.string(block); label = '@toolbar.codeblock'; break;
        case 'mermaid': text = block.code; label = 'Mermaid'; break;
        case 'formula': text = block.source; label = '@toolbar.formula'; break;
        case 'flowchart': text = block.nodes.map(n => n.label).join(' '); label = '@toolbar.flowchart'; break;
        case 'mindmap': text = mindMapText(block.mindData.nodeData); label = '@toolbar.mindmap'; break;
        case 'attachment': text = block.name; label = '@toolbar.attachment'; break;
        case 'video': text = block.name ?? ''; label = '@editor.video'; break;
        default: continue;
      }
      if (text?.trim()) parts.push({ text, label, target });
    }
  }
  return parts;
}

// Rebuild only the search projection. A simultaneous editor save always wins.
export async function updateRichIndex(id: string) {
  const record = await db.contents.get(id);
  if (record?.state.kind !== 'rich') return;
  const ydoc = new Y.Doc();
  const runtime = new YjsDocument(ydoc);
  try {
    const parts = richParts(runtime.restore(record.state.checkpoint));
    if (JSON.stringify(record.parts) === JSON.stringify(parts)) return;
    await db.transaction('rw', db.contents, db.searchIndex, async () => {
      if ((await db.contents.get(id))?.revision === record.revision) await db.searchIndex.put({ id, parts });
    });
  } finally {
    runtime.destroy();
    ydoc.destroy();
  }
}
