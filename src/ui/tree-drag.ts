import { useEffect, useRef, useState, type MouseEvent, type PointerEvent, type RefObject } from 'react';
import type { Placement } from '../db';
import { documentPath, type DocumentNode } from '../model';

type Drop = { id: string | null; placement: Placement };
type Session = { pointerId: number; id: string; x: number; y: number; active: boolean };

function placementAt(row: HTMLElement, y: number): Placement {
  const { top, height } = row.getBoundingClientRect();
  const margin = Math.min(9, height * 0.25);
  if (y < top + margin) return 'before';
  return y >= top + height - margin ? 'after' : 'inside';
}

// Use one pointer stream for mouse, pen and touch. It never transfers a file
// or a text fragment into the editor if the pointer leaves the sidebar.
export function useTreeDrag(tree: RefObject<HTMLDivElement | null>, nodes: ReadonlyMap<string, DocumentNode>,
  move: (id: string, target: string | null, placement: Placement) => void) {
  const session = useRef<Session | null>(null);
  const suppressClick = useRef(false);
  const preview = useRef<HTMLDivElement>(null);
  const [dragged, setDragged] = useState<string>();
  const [drop, setDrop] = useState<Drop>();

  function hit(s: Session) {
    const element = document.elementFromPoint(s.x, s.y);
    if (!element || !tree.current?.contains(element)) return;
    if (element.closest('.root-drop')) return { id: null, placement: 'inside' } as const;
    const row = element.closest<HTMLElement>('[data-node-id]');
    const id = row?.dataset.nodeId;
    if (!row || !id || documentPath(nodes, id).some(node => node.id === s.id)) return;
    return { id, placement: placementAt(row, s.y) };
  }
  function cancel() {
    session.current = null;
    setDragged(undefined);
    setDrop(undefined);
  }
  useEffect(() => {
    if (!dragged) return;
    const pane = tree.current?.closest<HTMLElement>('.sidebar-content');
    let frame = 0;
    function track() {
      const s = session.current;
      if (!s?.active) return;
      if (preview.current) {
        preview.current.style.left = Math.min(s.x + 14, innerWidth - preview.current.offsetWidth - 4) + 'px';
        preview.current.style.top = Math.min(s.y + 14, innerHeight - preview.current.offsetHeight - 4) + 'px';
      }
      if (pane) {
        const bounds = pane.getBoundingClientRect();
        if (s.x >= bounds.left && s.x <= bounds.right && s.y >= bounds.top && s.y <= bounds.bottom) {
          if (s.y - bounds.top < 25) pane.scrollTop -= 7;
          if (bounds.bottom - s.y < 64) pane.scrollTop += 7;
        }
      }
      const next = hit(s);
      setDrop(previous => previous?.id === next?.id && previous?.placement === next?.placement ? previous : next);
      frame = requestAnimationFrame(track);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') { event.preventDefault(); cancel(); }
    }
    track();
    window.addEventListener('blur', cancel);
    window.addEventListener('keydown', escape, true);
    return () => {
      window.removeEventListener('keydown', escape, true);
      window.removeEventListener('blur', cancel);
      cancelAnimationFrame(frame);
    };
  }, [dragged, tree, nodes]);

  function start(event: PointerEvent<HTMLButtonElement>, id: string) {
    if (!event.isPrimary || event.button !== 0 || event.ctrlKey) return;
    suppressClick.current = false;
    // The icon is the touch handle. Swiping a title still scrolls the tree.
    if (event.pointerType === 'touch' && !(event.target as Element).closest('.type-icon')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    session.current = { pointerId: event.pointerId, id, x: event.clientX, y: event.clientY, active: false };
  }
  const handlers = {
    onPointerMove(event: PointerEvent) {
      const s = session.current;
      if (!s || event.pointerId !== s.pointerId) return;
      if (!s.active) {
        if (Math.hypot(event.clientX - s.x, event.clientY - s.y) < 5) return;
        suppressClick.current = true;
        s.active = true;
        setDragged(s.id);
      }
      s.x = event.clientX;
      s.y = event.clientY;
    },
    onPointerUp(event: PointerEvent) {
      const s = session.current;
      if (!s || event.pointerId !== s.pointerId) return;
      const target = s.active && hit({ ...s, x: event.clientX, y: event.clientY });
      cancel();
      if (target) move(s.id, target.id, target.placement);
    },
    onLostPointerCapture(event: PointerEvent) {
      if (session.current?.pointerId === event.pointerId) cancel();
    },
    onClickCapture(event: MouseEvent) {
      if (suppressClick.current && event.detail && (event.target as Element).closest('.tree-link')) {
        event.stopPropagation();
        event.preventDefault();
      }
      suppressClick.current = false;
    },
  };
  return { dragged, drop, start, handlers, preview };
}
