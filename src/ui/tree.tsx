import { splitTitleIcon } from '../title';
import { t } from '../i18n';
import { Archive, ChevronDown, ChevronRight, Ellipsis, FileSymlink, FileText, FileCode2, History, Network, PencilLine, Plus, Presentation, Star, Table2, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useTreeDrag } from './tree-drag';
import { type Placement } from '../db';
import { byTreeOrder, typeLabel, type DocumentNode, type EditorKind } from '../model';

const nodeIcons = { rich: FileText, markdown: FileCode2, sheet: Table2, canvas: Network, slides: Presentation };
export function TypeIcon({ kind, size = 16 }: { kind: EditorKind; size?: number }) {
  const Icon = nodeIcons[kind];
  return <Icon data-dn-tip={typeLabel(kind)} data-kind={kind} className="type-icon" size={size} aria-hidden="true" />;
}

export function DocumentIcon({ doc, size = 16 }: { doc: DocumentNode; size?: number }) {
  const { icon } = splitTitleIcon(doc.title);
  return icon ? <span data-dn-tip={typeLabel(doc.kind)} className="type-icon" aria-hidden="true" style={{ fontSize: size }}>{icon}</span>
    : <TypeIcon kind={doc.kind} size={size} />;
}

export type TreeAction = 'backup' | 'history' | 'rename' | 'move' | 'star' | 'trash';

interface Props {
  nodes: DocumentNode[];
  expanded: ReadonlySet<string>;
  selected: string | null;
  toggle(id: string): void;
  select(node: DocumentNode): void;
  create(node: DocumentNode): void;
  action(kind: TreeAction, node: DocumentNode): void;
  move(id: string, target: string | null, placement: Placement): void;
}

interface MenuPosition { id: string; x: number; y: number }

function TreeMenu({ node, position, close, action }: {
  node: DocumentNode;
  position: MenuPosition;
  close(): void;
  action: Props['action'];
}) {
  const menu = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = menu.current!;
    element.style.left = Math.max(4, Math.min(position.x, innerWidth - element.offsetWidth - 6)) + 'px';
    element.style.top = Math.max(4, Math.min(position.y, innerHeight - element.offsetHeight - 6)) + 'px';
    element.querySelector('button')?.focus({ preventScroll: true });
    function dismiss(event: Event) {
      if (!element.contains(event.target as Node)) close();
    }
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('focusin', dismiss);
    document.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss, true);
      document.removeEventListener('focusin', dismiss);
      document.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('resize', dismiss);
    };
  }, [position, close]);
  function choose(kind: TreeAction) {
    close();
    action(kind, node);
  }
  return <div className="dn-tree-menu" ref={menu} role="menu" aria-label={t('nav.actions', { name: node.title })}
    onKeyDown={event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        document.querySelector<HTMLButtonElement>(`[data-node-id="${CSS.escape(node.id)}"] .tree-link`)?.focus();
        close();
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      const items = Array.from(event.currentTarget.querySelectorAll('button'));
      const index = items.indexOf(document.activeElement as HTMLButtonElement);
      items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
    }}>
    <button role="menuitem" type="button" onClick={() => choose('rename')}><PencilLine size={15} />{t('shell.rename')}<kbd>F2</kbd></button>
    <button role="menuitem" type="button" onClick={() => choose('star')}>
      <Star size={15} />{node.starredAt ? t('nav.unstar') : t('nav.star')}</button>
    <button role="menuitem" type="button" onClick={() => choose('move')}><FileSymlink size={15} />{t('files.movetodialog')}</button>
    <button role="menuitem" type="button" onClick={() => choose('backup')}><Archive size={15} />{t('backup.title')}</button>
    <button role="menuitem" type="button" onClick={() => choose('history')}><History size={15} />{t('history.title')}</button>
    <button role="menuitem" className="danger" type="button" onClick={() => choose('trash')}><Trash2 size={15} />{t('nav.trashaction')}</button>
  </div>;
}

export function DocumentTree(props: Props) {
  const { nodes, expanded, selected, toggle, select, create, move } = props;
  const [menu, setMenu] = useState<MenuPosition>();
  const closeMenu = useCallback(() => setMenu(undefined), []);
  const tree = useRef<HTMLDivElement>(null);
  const byId = useMemo(() => new Map(nodes.map(node => [node.id, node])), [nodes]);
  const { dragged, drop, start, handlers, preview } = useTreeDrag(tree, byId, move);
  const children = useMemo(() => {
    const map = new Map<string | null, DocumentNode[]>();
    for (const node of [...nodes].sort(byTreeOrder)) {
      const list = map.get(node.parentId) ?? [];
      list.push(node);
      map.set(node.parentId, list);
    }
    return map;
  }, [nodes]);
  const menuNode = menu && byId.get(menu.id);
  useEffect(() => {
    tree.current?.querySelector('.tree-row[data-selected]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selected]);
  useEffect(() => {
    const id = drop?.id;
    if (!id || drop.placement !== 'inside' || expanded.has(id) || !children.has(id)) return;
    const timer = window.setTimeout(() => toggle(id), 550);
    return () => window.clearTimeout(timer);
  }, [drop, expanded, children, toggle]);
  function navigate(event: KeyboardEvent<HTMLButtonElement>, node: DocumentNode) {
    if (event.metaKey || event.ctrlKey || event.altKey || event.nativeEvent.isComposing) return;
    const links = Array.from(tree.current!.querySelectorAll<HTMLButtonElement>('.tree-link'));
    const index = links.indexOf(event.currentTarget);
    switch (event.key) {
      case 'F2': props.action('rename', node); break;
      case 'Home': links[0]?.focus(); break;
      case 'End': links.at(-1)?.focus(); break;
      case 'ArrowUp': links[index - 1]?.focus(); break;
      case 'ArrowDown': links[index + 1]?.focus(); break;
      case 'ArrowRight':
        if (children.has(node.id)) {
          if (expanded.has(node.id)) links[index + 1]?.focus();
          else toggle(node.id);
        }
        break;
      case 'ArrowLeft':
        if (children.has(node.id) && expanded.has(node.id)) toggle(node.id);
        else if (node.parentId) tree.current?.querySelector<HTMLButtonElement>(`[data-node-id="${CSS.escape(node.parentId)}"] .tree-link`)?.focus();
        break;
      default: return;
    }
    event.preventDefault();
  }
  function renderBranch(parentId: string | null, depth = 0) {
    const branch = children.get(parentId);
    if (!branch?.length) return null;
    return <ul className={depth ? 'tree-branch' : 'document-tree'}>
      {branch.map(node => {
        const open = expanded.has(node.id);
        const hasChildren = children.has(node.id);
        return <li key={node.id}>
          <div className="tree-row" data-node-id={node.id}
            data-menu={menu?.id === node.id || undefined}
            onContextMenu={event => {
              event.preventDefault();
              setMenu({ id: node.id, x: event.clientX, y: event.clientY });
            }}
            data-selected={selected === node.id || undefined} data-drop={drop?.id === node.id ? drop.placement : undefined}
            data-dragged={dragged === node.id || undefined}>
            {hasChildren ? <button className="tree-chevron icon-button" type="button" onClick={() => toggle(node.id)}
              aria-expanded={open} aria-label={t(open ? 'nav.fold' : 'nav.expand', { name: node.title })}>
              {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            </button> : <span className="tree-chevron" />}
            <button className="tree-link" type="button" title={node.title} onPointerDown={event => start(event, node.id)}
              onClick={() => select(node)} onKeyDown={event => navigate(event, node)}
              aria-current={selected === node.id ? 'page' : undefined}>
              <DocumentIcon doc={node} /><span>{splitTitleIcon(node.title).text}</span>
            </button>
            <div className="tree-actions">
              <button className="icon-button" type="button" aria-label={t('nav.actions', { name: node.title })} title={t('common.more')}
                aria-haspopup="menu" aria-expanded={menu?.id === node.id} onClick={event => {
                  const bounds = event.currentTarget.getBoundingClientRect();
                  setMenu({ id: node.id, x: bounds.right - 130, y: bounds.bottom + 3 });
                }}><Ellipsis size={15} /></button>
              <button className="tree-add icon-button" type="button" onClick={() => create(node)}
                aria-label={t('nav.under', { name: node.title })} title={t('nav.child')}><Plus size={15} /></button>
            </div>
          </div>
          {open && renderBranch(node.id, depth + 1)}
        </li>;
      })}
    </ul>;
  }
  const hint = !drop ? t('move.target') : !drop.id ? t('move.root')
    : drop.placement === 'inside' ? t('move.inside') : drop.placement === 'before' ? t('move.before') : t('move.after');
  return <div ref={tree} {...handlers}>{renderBranch(null)}
    {dragged && <>
      <div className="root-drop" data-active={drop?.id === null || undefined}>{t('move.root')}</div>
      <div ref={preview} className="tree-drag-preview" aria-hidden="true">
        <span>{byId.get(dragged)?.title}</span><small>{hint}</small>
      </div>
    </>}
    {menu && menuNode && <TreeMenu position={menu} node={menuNode} close={closeMenu} action={props.action} />}
  </div>;
}
