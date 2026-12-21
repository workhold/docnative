import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface Option {
  label: string;
  value: string;
  disabled?: boolean;
}

interface Menu {
  anchor: HTMLElement;
  label: string;
  options: Option[];
  selected: number;
  choose(index: number): void;
  close(): void;
}

function MenuList({ anchor, label, options, selected, choose, close }: Menu) {
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(selected >= 0 && !options[selected]?.disabled ? selected : options.findIndex(o => !o.disabled));
  const actions = useRef({ choose, close });
  actions.current = { choose, close };
  useLayoutEffect(() => {
    const menu = list.current!;
    if (menu.showPopover) menu.showPopover();
    const position = () => {
      if (!anchor.isConnected || !anchor.getClientRects().length) return actions.current.close();
      const rect = anchor.getBoundingClientRect();
      const below = window.innerHeight - rect.bottom - 10;
      const above = rect.top - 10;
      const up = below < Math.min(220, menu.scrollHeight + 2) && above > below;
      menu.style.minWidth = Math.min(rect.width, innerWidth - 16) + 'px';
      menu.style.maxHeight = Math.max(48, Math.min(272, up ? above : below)) + 'px';
      menu.style.left = Math.max(8, Math.min(rect.left, innerWidth - menu.offsetWidth - 8)) + 'px';
      menu.style.top = (up ? rect.top - menu.offsetHeight - 4 : rect.bottom + 4) + 'px';
    };
    position();
    const outside = (event: Event) => {
      if (event.target instanceof Node && !menu.contains(event.target) && !anchor.contains(event.target)) actions.current.close();
    };
    const scroll = (event: Event) => { if (event.target !== menu) position(); };
    const resize = new ResizeObserver(position);
    resize.observe(anchor);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside, true);
    document.addEventListener('scroll', scroll, true);
    window.addEventListener('resize', position);
    window.addEventListener('blur', close);
    anchor.setAttribute('aria-expanded', 'true');
    anchor.setAttribute('aria-controls', id);
    return () => {
      resize.disconnect();
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside, true);
      document.removeEventListener('scroll', scroll, true);
      window.removeEventListener('resize', position);
      window.removeEventListener('blur', close);
      anchor.removeAttribute('aria-activedescendant');
      anchor.removeAttribute('aria-controls');
      if (anchor instanceof HTMLSelectElement) anchor.removeAttribute('aria-expanded');
      else anchor.setAttribute('aria-expanded', 'false');
    };
  }, [anchor, id]);

  useLayoutEffect(() => {
    if (active < 0) return;
    anchor.setAttribute('aria-activedescendant', id + '-' + active);
    const element = list.current!.children[active] as HTMLElement;
    const menu = list.current!;
    if (element.offsetTop < menu.scrollTop) menu.scrollTop = element.offsetTop - 4;
    if (element.offsetTop + element.offsetHeight > menu.scrollTop + menu.clientHeight) {
      menu.scrollTop = element.offsetTop + element.offsetHeight - menu.clientHeight + 4;
    }
  }, [active, id, anchor]);

  const prefix = useRef({ value: '', time: 0 });
  useLayoutEffect(() => {
    function navigate(event: KeyboardEvent) {
      if (event.isComposing || event.metaKey || event.ctrlKey) return;
      const key = event.key;
      if (key === 'Tab') { close(); return; }
      const printable = key.length === 1;
      if (!printable && !['Escape', 'Enter', 'Home', 'End', 'ArrowDown', 'ArrowUp'].includes(key)) return;
      event.preventDefault();
      event.stopPropagation();
      if (key === 'Escape') { close(); return; }
      if (key === 'Enter' || key === ' ') { if (active >= 0) choose(active); return; }
      const step = key === 'ArrowUp' || key === 'End' ? -1 : 1;
      const start = key === 'Home' ? -1 : key === 'End' ? options.length : active;
      let match = '';
      if (printable) {
        const now = performance.now();
        match = (now - prefix.current.time < 600 ? prefix.current.value : '') + key.toLocaleLowerCase();
        prefix.current = { value: match, time: now };
      }
      for (let i = 1; i <= options.length; i++) {
        const next = (start + i * step + options.length) % options.length;
        const item = options[next];
        if (!item.disabled && item.label.toLocaleLowerCase().startsWith(match)) { setActive(next); break; }
      }
    }
    window.addEventListener('keydown', navigate, true);
    return () => window.removeEventListener('keydown', navigate, true);
  }, [active, choose, close, options]);

  return createPortal(<div ref={list} id={id} popover="manual" role="listbox" aria-label={label}
    className="dn-dropdown-menu" onPointerDown={e => e.stopPropagation()} onMouseDown={e => e.preventDefault()}
    onClick={e => e.stopPropagation()}>
    {options.map((option, index) => <div key={index} role="option" id={id + '-' + index}
      aria-selected={selected === index} aria-disabled={option.disabled || undefined}
      data-active={active === index || undefined}
      onPointerMove={e => { if (!option.disabled && e.pointerType !== 'touch') setActive(index); }}
      onClick={() => { if (!option.disabled) choose(index); }}>
      <span>{option.label}</span>{selected === index && <Check size={15} />}
    </div>)}
  </div>, anchor.closest('dialog[open], .dn-app-shell') ?? document.body);
}

export function Dropdown<T extends string>({ label, value, options, change }: {
  label: string; value: T; options: Array<{ value: T; label: string }>; change(value: T): void;
}) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const selected = options.findIndex(item => item.value === value);
  const id = useId();
  return <div className="dn-field">
    <label htmlFor={id}>{label}</label>
    <button id={id} type="button" className="dn-dropdown" role="combobox" aria-label={label}
      aria-haspopup="listbox" aria-expanded={!!anchor}
      onClick={event => {
        event.currentTarget.focus();
        setAnchor(anchor ? null : event.currentTarget);
      }}
      onKeyDown={event => {
        if (!anchor && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
          event.preventDefault();
          setAnchor(event.currentTarget);
        }
      }}>
      <span>{options[selected]?.label}</span><ChevronDown size={16} />
    </button>
    {anchor && <MenuList anchor={anchor} label={label} options={options} selected={selected}
      close={() => setAnchor(null)} choose={index => { setAnchor(null); change(options[index].value); }} />}
  </div>;
}

// Keep editor-owned fields and change handlers intact, including the Markdown
// insertion control which resets its value immediately after each choice.
export function EditorDropdowns() {
  const [menu, setMenu] = useState<Menu | null>(null);
  useEffect(() => {
    function open(event: MouseEvent | KeyboardEvent) {
      const field = event.target;
      if (!(field instanceof HTMLSelectElement) || field.multiple || field.size > 1 || field.disabled) return;
      if (event instanceof KeyboardEvent) {
        if (!['ArrowDown', 'ArrowUp', 'Enter', ' ', 'F4'].includes(event.key)) return;
      } else if (event.button !== 0) return;
      event.preventDefault();
      if (event.type === 'mousedown') return;
      event.stopPropagation();
      field.focus({ preventScroll: true });
      const entries = Array.from(field.options).filter(option => !option.hidden);
      const close = () => setMenu(null);
      setMenu(current => current?.anchor === field ? null : {
        anchor: field, label: field.getAttribute('aria-label') || field.title || field.value,
        options: entries.map(item => ({ value: item.value, label: item.label, disabled: item.matches(':disabled') })),
        selected: entries.findIndex(item => item.selected), close,
        choose(index) {
          close();
          const option = entries[index];
          if (!field.isConnected || !field.contains(option) || option.selected) return;
          field.selectedIndex = option.index;
          field.dispatchEvent(new Event('input', { bubbles: true }));
          field.dispatchEvent(new Event('change', { bubbles: true }));
        },
      });
    }
    document.addEventListener('mousedown', open, true);
    document.addEventListener('click', open, true);
    document.addEventListener('keydown', open, true);
    return () => {
      document.removeEventListener('mousedown', open, true);
      document.removeEventListener('click', open, true);
      document.removeEventListener('keydown', open, true);
    };
  }, []);
  return menu && <MenuList {...menu} />;
}
