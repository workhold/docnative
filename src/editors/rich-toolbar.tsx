import { t } from '../i18n';
import {
  AlignCenter, AlignLeft, AlignRight, Bold, ChevronDown, Code, Columns3, Eraser, Highlighter, ImagePlus, Italic,
  FileChartColumn, Link2, Minus, MoreHorizontal, Network, Palette, Paperclip, Quote, Redo2, Sigma, Smile, Square, Strikethrough,
  Table2, Underline, Undo2, Workflow, type LucideIcon,
} from 'lucide-react';
import { FONT_FAMILIES, type BlockType, type EditorRangeRef, type RichElement, type RichTextEditorHandle } from '@smartdoca/slate';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Editor, Element, Range, Transforms } from 'slate';

type Command = (handle: RichTextEditorHandle) => void;
interface Tool { label: string; width: number; content: ReactNode; separator?: boolean }

function styles() {
  const paragraphStyles = [
    ['paragraph', t('toolbar.paragraph')], ['heading-one', t('toolbar.h1')], ['heading-two', t('toolbar.h2')], ['heading-three', t('toolbar.h3')],
    ['heading-four', t('toolbar.h4')], ['heading-five', t('toolbar.h5')], ['bulleted-list', t('toolbar.bullets')],
    ['numbered-list', t('toolbar.numbers')], ['todo', t('toolbar.todo')], ['block-quote', t('toolbar.quote')],
  ] as const satisfies ReadonlyArray<readonly [BlockType, string]>;
  const fontLabels = [t('toolbar.fontdefault'), t('toolbar.fonthei'), t('toolbar.fontsong'), t('toolbar.fontkai'), t('toolbar.fontmono')];
  return { paragraphStyles, fontLabels };
}
const fontSizes = [12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 64];
const foreground = ['#1f2329', '#646a73', '#3370ff', '#245bdb', '#13a870', '#d97706', '#e5484d', '#8b5cf6'];
const backgrounds = ['#fff1b8', '#dbeafe', '#dcfce7', '#fce7f3', '#f3e8ff', '#fee2e2', '#ffedd5', '#e5e7eb'];
const emojis = ['😀', '🙂', '😄', '😉', '😍', '🤔', '😎', '🎉', '👍', '👏', '💡', '💬', '✅', '❌', '⭐', '📌', '📎', '📄', '📅', '🚀', '❤️', '🌟', '📚', '🔍'];

const blank = () => ({ id: crypto.randomUUID(), children: [{ text: '' }] });

function visibleCount(width: number, items: Tool[]) {
  const total = items.reduce((sum, item) => sum + item.width + 2, 0) - 2;
  if (width >= total) return items.length;
  let used = 32;
  return items.findIndex(item => {
    used += item.width + 2;
    return used > width;
  });
}

function ToolbarMenu({ label, icon, children, panelClass = '' }: {
  label: string; icon: ReactNode; children: ReactNode; panelClass?: string;
}) {
  return <details className="dn-format-menu">
    <summary className="dn-format-trigger" aria-label={label} title={label}>{icon}</summary>
    <div className={`dn-format-panel ${panelClass}`}>{children}</div>
  </details>;
}

function hyperlink(raw: string) {
  const value = raw.trim();
  if (/^#doc\/[a-z0-9-]+$/i.test(value)) return value;
  if (!value) throw new Error(t('editor.invalid'));
  const url = new URL(/^[a-z][\w+.-]*:/i.test(value) ? value : 'https://' + value);
  if (!['https:', 'http:', 'mailto:', 'tel:'].includes(url.protocol)) throw new Error(t('editor.invalid'));
  return url.href;
}

function LinkForm({ handle, run, onError }: {
  handle: RichTextEditorHandle | null; run(command: Command): void; onError(error: unknown): void;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      const url = hyperlink(String(data.get('url') ?? ''));
      run(editor => editor.commands.insertLink(url, String(data.get('label') ?? '').trim() || undefined));
      event.currentTarget.reset();
    } catch (error) { onError(error); }
  }
  return <form className="dn-toolbar-link" onSubmit={submit}>
    <label>{t('editor.address')}<input name="url" placeholder="https://…" required /></label>
    <label>{t('editor.display')}<input name="label" placeholder={t('editor.keep')} /></label>
    <div>
      {handle?.query.isLinkActive() && <button type="button" onClick={() => run(editor => editor.commands.removeLink())}>{t('editor.unlink')}</button>}
      <button type="submit" disabled={!handle}>{t('editor.link')}</button>
    </div>
  </form>;
}

export function RichToolbar({ handle, onError }: { handle: RichTextEditorHandle | null; onError(error: unknown): void }) {
  const host = useRef<HTMLDivElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const fileKind = useRef<'media' | 'attachment'>('media');
  const retained = useRef<EditorRangeRef>(null);
  const [width, setWidth] = useState(950);
  const [tableSize, setTableSize] = useState([0, 0]);
  const marks = handle?.query.getSelection()?.marks;

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    function dismiss(event: PointerEvent) {
      element?.querySelectorAll('details[open]').forEach(menu => {
        if (!menu.contains(event.target as Node)) menu.removeAttribute('open');
      });
    }
    document.addEventListener('pointerdown', dismiss);
    return () => {
      observer.disconnect();
      document.removeEventListener('pointerdown', dismiss);
      retained.current?.dispose();
      retained.current = null;
    };
  }, []);

  function rememberSelection() {
    if (!handle?.editor.selection) return;
    retained.current?.dispose();
    retained.current = handle.retainSelection();
  }
  function run(command: Command, close = true) {
    try {
      if (!handle) return;
      const previous = retained.current?.current;
      if (previous && (!handle.editor.selection || Range.isCollapsed(handle.editor.selection))) {
        Transforms.select(handle.editor, previous);
      }
      command(handle);
      if (!close) return;
      host.current?.querySelectorAll('details[open]').forEach(menu => menu.removeAttribute('open'));
    } catch (error) { onError(error); }
    finally {
      if (close) {
        retained.current?.dispose();
        retained.current = null;
      }
    }
  }
  function pickFile(kind: 'media' | 'attachment') {
    if (!file.current) return;
    rememberSelection();
    fileKind.current = kind;
    file.current.accept = kind === 'media' ? 'image/*,video/*' : '';
    file.current.click();
  }
  const item = (label: string, Icon: LucideIcon, action: Command, pressed?: boolean): Tool => ({
    label, width: 30,
    content: <button type="button" className="dn-format-trigger" aria-label={label} title={label}
      disabled={!handle} aria-pressed={pressed} onClick={() => run(action)}><Icon size={16} /></button>,
  });
  const menu = (label: string, width: number, trigger: ReactNode, panel: ReactNode, panelClass?: string): Tool => ({
    label, width, content: <ToolbarMenu label={label} icon={trigger} panelClass={panelClass}>{panel}</ToolbarMenu>,
  });
  const divider = (label: string): Tool => ({
    label, width: 8, separator: true, content: <span role="separator" aria-orientation="vertical" className="dn-format-separator" />,
  });
  const choice = (label: string | number, action: Command, pressed?: boolean) => (
    <button type="button" key={label} aria-pressed={pressed} disabled={!handle} onClick={() => run(action)}>{label}</button>
  );
  const color = (background: boolean) => {
    const mark = background ? 'backgroundColor' : 'color';
    const label = background ? t('toolbar.background') : t('toolbar.textcolor');
    const value = marks?.[mark] || (background ? backgrounds[0] : foreground[0]);
    return menu(label, 30, <span className="dn-format-color" style={{ borderColor: value }}>
      {background ? <Highlighter size={15} /> : <Palette size={15} />}
    </span>, <>
      {choice(background ? t('toolbar.clearbackground') : t('toolbar.defaultcolor'), h => h.editor.removeMark(mark))}
      <div className="dn-format-swatches">{(background ? backgrounds : foreground).map(swatch =>
        <button type="button" className="dn-format-swatch" key={swatch} title={swatch} aria-label={swatch} aria-pressed={marks?.[mark] === swatch}
          style={{ backgroundColor: swatch }} onClick={() => run(h => h.commands.toggleMark(mark, swatch))} />)}
      </div>
      <label className="dn-format-color-input">{t('toolbar.customcolor')}<input type="color" aria-label={t('toolbar.customcolor')}
        value={/^#[0-9a-f]{6}$/i.test(value) ? value : foreground[0]}
        onChange={event => run(h => h.commands.toggleMark(mark, event.target.value), false)} /></label>
    </>);
  };

  const { paragraphStyles, fontLabels } = styles();
  const block = paragraphStyles.find(([type]) => handle?.query.isBlockActive(type));
  const font = FONT_FAMILIES.findIndex(family => family.value === (marks?.fontFamily ?? ''));
  const insert = (make: () => RichElement): Command => h => h.commands.insertBlock(make());
  const tools: Tool[] = [
    item(t('toolbar.undo'), Undo2, h => h.commands.undo()),
    item(t('toolbar.redo'), Redo2, h => h.commands.redo()),
    divider('paragraph-group'),
    menu(t('toolbar.block'), 74, <>{block?.[1] ?? t('toolbar.paragraph')}<ChevronDown size={12} /></>,
      paragraphStyles.map(([type, label]) => choice(label, h => h.commands.toggleBlock(type), block?.[0] === type))),
    menu(t('toolbar.font'), 80, <>{fontLabels[font] ?? t('toolbar.font')}<ChevronDown size={12} /></>,
      FONT_FAMILIES.map(({ value }, index) => choice(fontLabels[index], h => h.commands.setFontFamily(value || undefined), font === index))),
    menu(t('toolbar.fontsize'), 47, <>{marks?.fontSize ?? 16}<ChevronDown size={12} /></>,
      fontSizes.map(size => choice(size, h => h.commands.toggleMark('fontSize', size), marks?.fontSize === size)), 'dn-format-size-menu'),
    color(false), color(true),
    ...([
      [t('toolbar.bold'), Bold, 'bold'], [t('toolbar.italic'), Italic, 'italic'], [t('toolbar.underline'), Underline, 'underline'],
      [t('toolbar.strike'), Strikethrough, 'strikethrough'], [t('toolbar.inlinecode'), Code, 'code'],
    ] as const).map(([label, icon, mark]) => item(label, icon, h => h.commands.toggleMark(mark), Boolean(handle?.query.isMarkActive(mark)))),
    item(t('toolbar.clear'), Eraser, h => h.commands.clearFormatting()),
    ...([
      [t('toolbar.alignleft'), AlignLeft, 'left'], [t('toolbar.aligncenter'), AlignCenter, 'center'], [t('toolbar.alignright'), AlignRight, 'right'],
    ] as const).map(([label, icon, align]) => item(label, icon, h => {
      Transforms.setNodes(h.editor, { align }, { match: node => Element.isElement(node) && Editor.isBlock(h.editor, node), mode: 'lowest' });
    }, Boolean(handle?.editor.selection && Array.from(Editor.nodes(handle.editor, {
      match: node => Element.isElement(node) && node.align === align, mode: 'lowest',
    })).length))),
    menu(t('toolbar.link'), 30, <Link2 size={16} />, <LinkForm handle={handle} onError={onError} run={run} />, 'dn-format-link-panel'),
    menu(t('toolbar.emoji'), 30, <Smile size={16} />, <div className="dn-format-emojis">
      {emojis.map(emoji => choice(emoji, h => { h.commands.focus(); h.editor.insertText(emoji); }))}
    </div>),
    divider('insert-group'),
    item(t('toolbar.codeblock'), Code, insert(() => ({ ...blank(), type: 'code-block', language: 'typescript', code: '' }))),
    item(t('editor.mermaid'), FileChartColumn, h => h.commands.insertMermaid()),
    item(t('toolbar.formula'), Sigma, h => h.commands.insertFormula()),
    item(t('toolbar.quote'), Quote, h => h.commands.toggleBlock('block-quote')),
    item(t('toolbar.divider'), Minus, insert(() => ({ ...blank(), type: 'divider' }))),
    item(t('toolbar.card'), Square, insert(() => ({ ...blank(), type: 'card', children: [{ ...blank(), type: 'paragraph' }] }))),
    item(t('toolbar.flowchart'), Workflow, insert(() => ({
      ...blank(), type: 'flowchart', width: 600,
      nodes: [
        { id: 'start', label: t('toolbar.diagramstart'), shape: 'terminator', x: 30, y: 60, width: 120, height: 56 },
        { id: 'step', label: t('toolbar.diagramstep'), shape: 'process', x: 220, y: 60, width: 120, height: 56 },
        { id: 'end', label: t('toolbar.diagramend'), shape: 'terminator', x: 410, y: 60, width: 120, height: 56 },
      ],
      edges: [{ id: 'start-step', source: 'start', target: 'step', arrow: 'end' },
        { id: 'step-end', source: 'step', target: 'end', arrow: 'end' }],
    }))),
    item(t('toolbar.mindmap'), Network, insert(() => ({
      ...blank(), type: 'mindmap', width: 600,
      mindData: { direction: 2, nodeData: { id: crypto.randomUUID(), topic: t('toolbar.diagramtopic'), expanded: true,
        children: [t('toolbar.diagrambranchone'), t('toolbar.diagrambranchtwo')].map(topic => ({ id: crypto.randomUUID(), topic })) } },
    }))),
    { label: t('toolbar.media'), width: 30, content: <button type="button" className="dn-format-trigger"
      aria-label={t('toolbar.media')} title={t('toolbar.media')} disabled={!handle} onClick={() => pickFile('media')}><ImagePlus size={16} /></button> },
    { label: t('toolbar.attachment'), width: 30, content: <button type="button" className="dn-format-trigger"
      aria-label={t('toolbar.attachment')} title={t('toolbar.attachment')} disabled={!handle} onClick={() => pickFile('attachment')}><Paperclip size={16} /></button> },
    menu(t('toolbar.table'), 44, <><Table2 size={16} /><ChevronDown size={12} /></>, <>
      <div className="dn-format-table-size">{tableSize[0] ? t('editor.size', { rows: tableSize[0], cols: tableSize[1] }) : t('editor.grid')}</div>
      <div className="dn-format-table-grid" onMouseLeave={() => setTableSize([0, 0])}>
        {Array.from({ length: 36 }, (_, index) => {
          const row = Math.floor(index / 6) + 1;
          const column = index % 6 + 1;
          return <button type="button" key={index} aria-label={t('editor.size', { rows: row, cols: column })} title={t('editor.size', { rows: row, cols: column })}
            data-in-range={row <= tableSize[0] && column <= tableSize[1] || undefined}
            onMouseEnter={() => setTableSize([row, column])} onFocus={() => setTableSize([row, column])}
            onClick={() => run(h => h.commands.insertTable(row, column))} />;
        })}
      </div>
    </>),
    menu(t('toolbar.columns'), 44, <><Columns3 size={16} /><ChevronDown size={12} /></>,
      ([2, 3, 4] as const).map(count => choice(t('editor.columns', { count }), h => h.commands.insertColumns(count)))),
  ];
  const count = visibleCount(width, tools);
  const overflow = tools.slice(count).filter(tool => !tool.separator);

  return <div className="dn-rich-toolbar" role="toolbar" aria-label={t('toolbar.label')} ref={host}
    onKeyDown={event => {
      if (event.key === 'Escape') {
        host.current?.querySelectorAll('details[open]').forEach(menu => menu.removeAttribute('open'));
        handle?.commands.focus();
      }
    }}
    onMouseDown={event => {
      if ((event.target as HTMLElement).closest('button,summary')) {
        if (!retained.current || !host.current?.querySelector('details[open]')) rememberSelection();
        event.preventDefault();
      }
    }}>
    {tools.slice(0, count).map(tool => <div key={tool.label} className="dn-format-item" style={{ width: tool.width }}>{tool.content}</div>)}
    {overflow.length > 0 && <ToolbarMenu label={t('toolbar.more')} icon={<MoreHorizontal size={17} />} panelClass="dn-format-overflow">
      {overflow.map(tool => <div className="dn-format-overflow-item" key={tool.label}>{tool.content}
        <span aria-hidden="true">{tool.label}</span></div>)}
    </ToolbarMenu>}
    <input type="file" hidden ref={file} onChange={event => {
      const selected = event.target.files?.[0];
      event.target.value = '';
      if (!selected) return;
      run(h => {
        const upload = fileKind.current === 'media' ? h.commands.uploadMedia(selected) : h.commands.uploadAttachment(selected);
        void upload.catch(onError);
      });
    }} />
  </div>;
}
