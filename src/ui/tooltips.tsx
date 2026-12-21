import { useEffect, useRef } from 'react';

// Delegate so buttons in lazy-loaded editors, menus and dialogs work as well.
const selector = '[data-dn-tip], button, summary, [data-tooltip], [role="button"], select[title], label[title], .uos-editor__sheet-add';

function trigger(target: EventTarget | null) {
  if (!(target instanceof Element)) return null;
  const element = target.closest(selector);
  if (!element || element.matches('.dn-drawer-backdrop, .tree-link, .note-jump, .search-result')) return null;
  return element;
}

export function Tooltips() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bubble = ref.current!;
    let current: Element | null = null;
    let timer: number | undefined;
    let restoreTitle: (() => void) | undefined;
    const resize = new ResizeObserver(() => {
      if (current && !current.getClientRects().length) hide();
    });

    function hide() {
      clearTimeout(timer);
      resize.disconnect();
      if (bubble.matches(':popover-open')) bubble.hidePopover();
      restoreTitle?.();
      restoreTitle = undefined;
      current = null;
    }

    function show(anchor: Element | null) {
      if (anchor === current) return;
      hide();
      if (!anchor) return;
      const title = anchor.getAttribute('title');
      const text = anchor.getAttribute('data-dn-tip') || anchor.getAttribute('data-tooltip') || title || anchor.getAttribute('aria-label')
        || (anchor.querySelector('svg') && anchor.textContent?.trim());
      if (!text) return;
      current = anchor;
      // Suppress the delayed browser tooltip only for this hover.
      if (title || anchor.parentElement?.closest('[title]')) {
        const needsLabel = title && !anchor.hasAttribute('aria-label') && !anchor.textContent?.trim();
        if (needsLabel) anchor.setAttribute('aria-label', title);
        anchor.setAttribute('title', '');
        restoreTitle = () => {
          if (anchor.getAttribute('title') === '') {
            if (title === null) anchor.removeAttribute('title');
            else anchor.setAttribute('title', title);
          }
          if (needsLabel && anchor.getAttribute('aria-label') === title) anchor.removeAttribute('aria-label');
        };
      }
      timer = window.setTimeout(() => {
        if (!anchor.isConnected || !anchor.getClientRects().length) return hide();
        // The block menu can open during the hover delay. Keep the native title suppressed too.
        if (anchor.matches('.sk-grip[aria-expanded="true"]')) return;
        const rect = anchor.getBoundingClientRect();
        bubble.textContent = text;
        bubble.showPopover();
        const x = rect.left + (rect.width - bubble.offsetWidth) / 2;
        const above = rect.top - bubble.offsetHeight - 7;
        const y = above >= 6 ? above : rect.bottom + 7;
        bubble.style.left = Math.max(6, Math.min(x, innerWidth - bubble.offsetWidth - 6)) + 'px';
        bubble.style.top = Math.max(6, Math.min(y, innerHeight - bubble.offsetHeight - 6)) + 'px';
        resize.observe(anchor);
      }, 300);
    }

    const hover = (event: PointerEvent) => {
      if (event.pointerType !== 'touch' && !event.buttons) show(trigger(event.target));
    };
    const leave = (event: PointerEvent) => {
      if (current && trigger(event.relatedTarget) !== current) hide();
    };
    const focus = (event: FocusEvent) => {
      if (event.target instanceof Element && event.target.matches(':focus-visible')) show(trigger(event.target));
    };
    const controller = new AbortController();
    const options = { capture: true, signal: controller.signal };
    document.addEventListener('pointerover', hover, options);
    document.addEventListener('pointerout', leave, options);
    document.addEventListener('focusin', focus, options);
    for (const event of ['focusout', 'pointerdown', 'pointercancel', 'keydown', 'scroll']) {
      document.addEventListener(event, hide, options);
    }
    window.addEventListener('resize', hide, options);
    window.addEventListener('blur', hide, options);
    return () => { controller.abort(); hide(); };
  }, []);
  return <div ref={ref} role="tooltip" popover="manual" className="dn-tooltip" />;
}
