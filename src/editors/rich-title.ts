import { Editor, Node, Transforms, type Point } from 'slate';
import { lineTitle } from '../title';
import type { EditorValue } from '@smartdoca/slate';

export function richTitle(value: EditorValue) {
  return lineTitle('rich', value[0] ? Node.string(value[0]) : '');
}

export function titleBlock(title: string) {
  return { id: crypto.randomUUID(), type: 'paragraph' as const, title: 'h1' as const, children: [{ text: title }] };
}

// Replace only the changed range so unchanged runs keep marks, links and Yjs anchors.
export function renameRich(editor: Editor, title: string) {
  const block = editor.children[0];
  if (!block || !('type' in block) || block.type !== 'paragraph') {
    Transforms.insertNodes(editor, titleBlock(title), { at: [0] });
    return;
  }
  const original = Array.from(Node.string(block).split('\n', 1)[0]);
  const next = Array.from(title);
  let left = 0, right = 0;
  while (left < original.length && original[left] === next[left]) left++;
  while (right < Math.min(original.length, next.length) - left && original.at(-1 - right) === next.at(-1 - right)) right++;
  function point(offset: number): Point {
    for (const [leaf, path] of Node.texts(block)) {
      if (offset <= leaf.text.length) return { path: [0, ...path], offset };
      offset -= leaf.text.length;
    }
    return Editor.end(editor, [0]);
  }
  const anchor = point(original.slice(0, left).join('').length);
  const focus = point(original.slice(0, original.length - right).join('').length);
  Transforms.insertText(editor, next.slice(left, next.length - right).join(''), { at: { anchor, focus } });
}
