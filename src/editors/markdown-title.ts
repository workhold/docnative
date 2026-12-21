import { fromMarkdown } from 'mdast-util-from-markdown';
import type * as Y from 'yjs';

// Preserve the surrounding Markdown when a single formatted label is renamed.
export function renameMarkdown(text: Y.Text, title: string) {
  const first = text.toString().split('\n', 1)[0];
  const prefix = /^[ \t]{0,3}#{1,6}(?:[ \t]+|(?=\r?$))/.exec(first)?.[0] ?? '';
  let start = prefix.length;
  let end = first.endsWith('\r') ? first.length - 1 : first.length;
  if (prefix) end -= /[ \t]+#+[ \t]*$/.exec(first.slice(start, end))?.[0].length ?? 0;
  const replacement = fromMarkdown(title).children[0];
  if (replacement?.type === 'paragraph' && replacement.children.every(child => child.type === 'text')) {
    const root = fromMarkdown(first);
    let node: typeof root | typeof root.children[number] = root;
    while ('children' in node && node.children.length === 1) node = node.children[0];
    if (node.type === 'text' && node.position?.start.offset != null && node.position.end.offset != null) {
      start = node.position.start.offset;
      end = node.position.end.offset;
    }
  }
  text.doc!.transact(() => {
    text.delete(start, end - start);
    text.insert(start, /#$/.test(prefix) ? ' ' + title : title);
  });
}
