import { t } from '../i18n';
import { MessageSquare } from 'lucide-react';
import { findBlockPath, type RichEditor, type RichTextEditorHandle } from '@smartdoca/slate';
import type { CommentAnchor, YjsDocument } from '@smartdoca/slate/yjs';
import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { Editor, Element, Node, Path, Range, Text, Transforms, type Point } from 'slate';
import { ReactEditor } from 'slate-react';
import type { AnnotationTarget, RichAnnotationAnchor, RichAnnotationPart } from '../model';

const mediaTypes = new Set(['image', 'video', 'attachment', 'flowchart', 'mindmap', 'mermaid']);
const mediaSelector = '.sk-image, .sk-video, .sk-attachment, .sk-diagram-figure, .sk-mermaid-preview';

export function richAnchorParts(anchor: RichAnnotationAnchor) {
  return 'parts' in anchor ? anchor.parts : [anchor];
}

export function isBlockAnchor(part: RichAnnotationPart): part is Extract<RichAnnotationPart, { kind: 'block' }> {
  return 'kind' in part && part.kind === 'block';
}

function blockQuote(node: Element) {
  if (node.type === 'mermaid') return node.code.trim() || t('editor.mermaid');
  if (node.type === 'flowchart') return node.nodes.map(item => item.label).filter(Boolean).join(' → ') || t('toolbar.flowchart');
  if (node.type === 'mindmap') return node.mindData.nodeData.topic || t('toolbar.mindmap');
  if (node.type === 'image') return node.caption || node.alt || t('common.image');
  if (node.type === 'video') return node.name || t('editor.video');
  if (node.type === 'attachment') return node.name || t('toolbar.attachment');
  return t('editor.selected');
}

function offsetWithinBlock(editor: RichEditor, block: Element, path: Path, point: Point) {
  let length = 0;
  function visit(node: Node, at: Path): boolean {
    if (Text.isText(node)) {
      if (Path.equals(at, point.path)) { length += point.offset; return true; }
      length += node.text.length;
    } else if (Element.isElement(node) && (Editor.isVoid(editor, node) || String(node.type) === 'mention')) {
      length += 1;
    } else if ('children' in node) {
      return node.children.some((child, index) => visit(child, [...at, index]));
    }
    return false;
  }
  visit(block, path);
  return length;
}

function selectedText(editor: RichEditor, host: HTMLElement | null) {
  const selection = host?.ownerDocument.getSelection();
  if (!selection?.anchorNode || !selection.focusNode || selection.isCollapsed ||
      !host?.contains(selection.anchorNode) || !host.contains(selection.focusNode)) return null;
  return ReactEditor.toSlateRange(editor, selection, { exactMatch: false, suppressThrow: true });
}

export function captureRichNote(
  handle: RichTextEditorHandle, runtime: YjsDocument, host: HTMLElement | null, blockId?: string,
): AnnotationTarget | null {
  const editor = handle.editor;
  const code = !blockId && handle.getCodeSelection();
  if (code) {
    if (code.start === code.end) return null;
    try {
      const value = runtime.createCodeCommentAnchor(code);
      return { anchor: { kind: 'rich', value }, quote: value.quote };
    } catch { return null; }
  }
  const mediaPath = blockId ? findBlockPath(editor, blockId) : undefined;
  const selection = mediaPath ? Editor.range(editor, mediaPath) : selectedText(editor, host) ?? editor.selection;
  if (!selection) return null;
  const parts: RichAnnotationPart[] = [];
  for (const [node, path] of Editor.nodes(editor, {
    at: selection, voids: true,
    match: item => Element.isElement(item) && (mediaTypes.has(item.type) ||
      (Editor.isBlock(editor, item) && !Editor.hasBlocks(editor, item) && !Editor.isVoid(editor, item))),
  })) {
    if (!Element.isElement(node) || !node.id) continue;
    if (mediaTypes.has(node.type)) {
      const hit = Range.isCollapsed(selection)
        ? Path.isAncestor(path, selection.anchor.path) || Path.equals(path, selection.anchor.path)
        : Boolean(Range.intersection(selection, Editor.range(editor, path)));
      if (hit) parts.push({ kind: 'block', blockId: node.id, quote: blockQuote(node) });
    } else {
      const range = Range.intersection(selection, Editor.range(editor, path));
      if (!range || Range.isCollapsed(range)) continue;
      const [from, to] = Range.edges(range);
      const start = offsetWithinBlock(editor, node, path, from);
      const end = offsetWithinBlock(editor, node, path, to);
      if (end > start) parts.push(runtime.createCommentAnchor(node.id, start, end));
    }
  }
  if (!parts.length) return null;
  const value = parts.length === 1 && !isBlockAnchor(parts[0]) ? parts[0] : { parts };
  return { anchor: { kind: 'rich', value }, quote: parts.map(part => part.quote).join('\n') };
}

export function revealRichNote(
  handle: RichTextEditorHandle, anchor: RichAnnotationAnchor,
  runtime: YjsDocument,
  resolve: (editor: RichEditor, value: CommentAnchor) => Range | null,
) {
  if (!('parts' in anchor)) {
    const range = runtime.resolveTextCommentAnchor(anchor)?.codeInputRange;
    if (range) {
      const result = handle.revealCodeRange(anchor.blockId, ...range);
      if (!result) return false;
      result.element.scrollIntoView({ block: 'center' });
      return true;
    }
  }
  const matches = richAnchorParts(anchor).flatMap(part => {
    const path = findBlockPath(handle.editor, part.blockId);
    if (!path) return [];
    const range = isBlockAnchor(part) ? Editor.range(handle.editor, path) : resolve(handle.editor, part);
    return range ? [{ part, range }] : [];
  });
  if (!matches.length) return false;
  handle.revealBlock(matches.at(-1)!.part.blockId);
  handle.scrollToBlock(matches[0].part.blockId, { block: 'center' });
  Transforms.select(handle.editor, { anchor: Range.start(matches[0].range), focus: Range.end(matches.at(-1)!.range) });
  handle.commands.focus();
  return true;
}

type Trigger = { toolbar?: HTMLElement; left?: number; top?: number; blockId?: string };

export function RichNoteAction({ handle, host, capture, create, onError }: {
  handle: RichTextEditorHandle | null;
  host: RefObject<HTMLDivElement | null>;
  capture(blockId?: string): AnnotationTarget | null;
  create(target: AnnotationTarget): void;
  onError(error: unknown): void;
}) {
  const [trigger, setTrigger] = useState<Trigger | null>(null);
  useEffect(() => {
    const root = host.current;
    if (!root || !handle) return;
    const document = root.ownerDocument;
    let pickedMedia: HTMLElement | null = null;
    let frame = 0;
    function publish(next: Trigger | null) {
      setTrigger(previous => previous?.toolbar === next?.toolbar && previous?.left === next?.left &&
        previous?.top === next?.top && previous?.blockId === next?.blockId ? previous : next);
    }
    function update() {
      const code = handle?.getCodeSelection();
      if (code) {
        const rect = code.end > code.start && handle?.getCodeRangeRects(code.blockId, code.start, code.end)
          .find(r => r.bottom > 0 && r.top < innerHeight && r.left < innerWidth && r.right > 0);
        publish(rect ? {
          left: Math.max(6, Math.min(innerWidth - 44, rect.left + rect.width / 2 - 16)),
          top: rect.top > 135 ? rect.top - 38 : rect.bottom + 6,
        } : null);
        return;
      }
      const media = root?.querySelector<HTMLElement>('.sk-image.is-selected, .sk-video.is-selected, .sk-attachment.is-selected, .sk-diagram-figure.is-selected')
        ?? (root?.contains(pickedMedia) ? pickedMedia : null);
      const blockId = media?.closest<HTMLElement>('[data-block-id]')?.dataset.blockId;
      const selection = document.getSelection();
      const hasText = !selection?.isCollapsed && selectedText(handle!.editor, root ?? null);
      if (!blockId && !hasText) { publish(null); return; }
      const toolbar = blockId ? null : root?.querySelector<HTMLElement>('.sk-floating');
      if (toolbar?.getBoundingClientRect().width) { publish({ toolbar }); return; }
      const bounds = blockId ? media?.getBoundingClientRect() : selection?.getRangeAt(0).getBoundingClientRect();
      if (!bounds || bounds.bottom < 0 || bounds.top > innerHeight || !bounds.height) { publish(null); return; }
      publish({
        blockId,
        left: Math.max(6, Math.min(innerWidth - 44, blockId ? bounds.left : bounds.left + bounds.width / 2 - 16)),
        top: bounds.top > 92 ? bounds.top - 38 : bounds.bottom + 6,
      });
    }
    function schedule() { cancelAnimationFrame(frame); frame = requestAnimationFrame(update); }
    function rememberMedia(event: PointerEvent) {
      pickedMedia = (event.target as HTMLElement).closest<HTMLElement>(mediaSelector);
      schedule();
    }
    function clearMedia(event: PointerEvent) {
      if (!(event.target as HTMLElement).closest(mediaSelector + ', .dn-selection-note')) {
        pickedMedia = null;
        schedule();
      }
    }
    const observer = new MutationObserver(schedule);
    observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    document.addEventListener('selectionchange', schedule);
    document.addEventListener('pointerdown', clearMedia);
    document.addEventListener('scroll', schedule, true);
    root.addEventListener('pointerup', rememberMedia);
    root.addEventListener('select', schedule, true);
    root.addEventListener('focusout', schedule);
    window.addEventListener('resize', schedule);
    schedule();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      document.removeEventListener('selectionchange', schedule);
      document.removeEventListener('pointerdown', clearMedia);
      document.removeEventListener('scroll', schedule, true);
      root.removeEventListener('pointerup', rememberMedia);
      root.removeEventListener('select', schedule, true);
      root.removeEventListener('focusout', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [handle, host]);
  if (!trigger?.toolbar && trigger?.left === undefined) return null;
  const button = <button className="dn-selection-note" type="button" title={t('notes.annotate')} aria-label={t('notes.annotate')}
    onMouseDown={event => event.preventDefault()} onClick={() => {
      const target = capture(trigger.blockId);
      if (target) create(target);
      else onError(new Error(t('notes.reselect')));
    }}><MessageSquare size={17} /></button>;
  if (trigger.toolbar) return createPortal(button, trigger.toolbar);
  return createPortal(
    <div className="dn-rich-note-floating" style={{ left: trigger.left, top: trigger.top }}>{button}</div>,
    host.current?.closest('.dn-app-shell') ?? document.body,
  );
}

export function RichBlockNotes({ host, notes, active, onClick, revision }: {
  host: RefObject<HTMLDivElement | null>;
  notes: ReadonlyMap<string, string[]>;
  active?: string;
  onClick(...ids: string[]): void;
  revision: number;
}) {
  const [targets, setTargets] = useState<Array<{ id: string; element: HTMLElement }>>([]);
  useLayoutEffect(() => {
    const root = host.current;
    if (!root || !notes.size) { setTargets([]); return; }
    function read() {
      const found = [...notes.keys()].flatMap(id => {
        const element = root!.querySelector<HTMLElement>(`[data-block-id="${CSS.escape(id)}"]`);
        return element ? [{ id, element }] : [];
      });
      setTargets(previous => previous.length === found.length &&
        previous.every((target, index) => target.element === found[index].element) ? previous : found);
    }
    const observer = new MutationObserver(read);
    observer.observe(root, { subtree: true, childList: true });
    read();
    return () => observer.disconnect();
  }, [host, notes, revision]);

  return targets.map(({ id, element }) => {
    const ids = notes.get(id);
    if (!ids?.length) return null;
    return createPortal(<button type="button" className="dn-block-note" data-active={ids.includes(active ?? '') || undefined}
      title={t('notes.here')} aria-label={t('notes.here') + ' (' + ids.length + ')'}
      onMouseDown={event => event.preventDefault()} onClick={event => { event.stopPropagation(); onClick(...ids); }}>
      <MessageSquare size={14} />{ids.length}
    </button>, element, id);
  });
}

// Native code inputs cannot contain inline Slate marks. Draw in the host's
// coordinates so typing, selecting and copying still go through the textarea.
export function RichCodeNotes({ host, handle, runtime, notes, active, onClick, revision }: {
  host: RefObject<HTMLDivElement | null>;
  handle: RichTextEditorHandle;
  runtime: YjsDocument;
  notes: Array<{ id: string; anchor: CommentAnchor }>;
  active?: string;
  onClick(...ids: string[]): void;
  revision: number;
}) {
  const [marks, setMarks] = useState<Array<{ id: string; left: number; top: number; width: number; height: number }>>([]);
  useLayoutEffect(() => {
    const root = host.current;
    const editor = root?.querySelector('.dn-rich-editor');
    if (!root || !editor) return;
    let frame = 0;
    const measure = () => {
      const origin = root.getBoundingClientRect();
      setMarks(notes.flatMap(({ id, anchor }) => {
        const range = runtime.resolveTextCommentAnchor(anchor)?.codeInputRange;
        if (!range) return [];
        return handle.getCodeRangeRects(anchor.blockId, ...range).map(rect => ({
          id, left: rect.left - origin.left, top: rect.top - origin.top, width: rect.width, height: rect.height,
        }));
      }));
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    const resize = new ResizeObserver(schedule);
    const changes = new MutationObserver(schedule);
    resize.observe(editor);
    changes.observe(editor, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'class'] });
    editor.addEventListener('scroll', schedule, true);
    schedule();
    return () => {
      resize.disconnect();
      changes.disconnect();
      editor.removeEventListener('scroll', schedule, true);
      cancelAnimationFrame(frame);
    };
  }, [host, handle, runtime, notes, revision]);
  useEffect(() => {
    const root = host.current;
    if (!root) return;
    const pick = (event: MouseEvent) => {
      if (!(event.target instanceof HTMLTextAreaElement) || event.target.selectionStart !== event.target.selectionEnd) return;
      const bounds = root.getBoundingClientRect();
      const x = event.clientX - bounds.left;
      const y = event.clientY - bounds.top;
      const hits = marks.filter(m => x >= m.left && x <= m.left + m.width && y >= m.top && y <= m.top + m.height);
      if (hits.length) onClick(...hits.map(hit => hit.id));
    };
    root.addEventListener('click', pick, true);
    return () => root.removeEventListener('click', pick, true);
  }, [marks, host, onClick]);
  return <div className="dn-code-marks" aria-hidden="true">
    {marks.map(({ id, ...style }, index) => <span key={index} style={style} data-active={id === active || undefined} />)}
  </div>;
}
