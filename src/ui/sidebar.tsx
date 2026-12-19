import { t } from '../i18n';
import { useCallback, useEffect, useRef, useState } from 'react';

const narrowScreen = window.matchMedia('(max-width: 720px)');
const defaultWidth = 268;
const minWidth = 226;
const maxWidth = 480;

export function readPreference(key: string) {
  try { return localStorage.getItem('docnative.' + key); }
  catch { return null; }
}

export function remember(key: string, value: string) {
  try { localStorage.setItem('docnative.' + key, value); }
  catch { /* Preferences are optional. The active workspace still uses the choice. */ }
}

export function useSidebar() {
  const [narrow, setNarrow] = useState(narrowScreen.matches);
  const [collapsed, setCollapsed] = useState(() => readPreference('collapsed') === 'true');
  const [drawer, setDrawer] = useState(false);
  const visible = narrow ? drawer : !collapsed;
  useEffect(() => {
    function changed() {
      setNarrow(narrowScreen.matches);
      setDrawer(false);
    }
    narrowScreen.addEventListener('change', changed);
    return () => narrowScreen.removeEventListener('change', changed);
  }, []);
  const setVisible = useCallback((show: boolean) => {
    if (narrow) setDrawer(show);
    else {
      setCollapsed(!show);
      remember('collapsed', String(!show));
    }
  }, [narrow]);
  return { narrow, visible, setVisible, closeDrawer: () => setDrawer(false) };
}

function bounded(width: number) {
  return Math.max(minWidth, Math.min(maxWidth, Math.round(width)));
}

export function SidebarResize() {
  const [width, setWidth] = useState(() => bounded(Number(readPreference('sidebarWidth')) || defaultWidth));
  const grip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const shell = grip.current?.closest<HTMLElement>('.dn-app-shell');
    shell?.style.setProperty('--sidebar-width', width + 'px');
  }, [width]);
  function change(next: number) {
    setWidth(bounded(next));
    remember('sidebarWidth', String(bounded(next)));
  }
  return <div className="dn-sidebar-grip" ref={grip} role="separator" tabIndex={0}
    aria-label={t('nav.resize')} aria-orientation="vertical" aria-valuenow={width}
    aria-valuemin={minWidth} aria-valuemax={maxWidth} title={t('nav.reset')}
    onPointerDown={event => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
    }}
    onPointerMove={event => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) setWidth(bounded(event.clientX));
    }}
    onLostPointerCapture={() => remember('sidebarWidth', String(width))}
    onDoubleClick={() => change(defaultWidth)}
    onKeyDown={event => {
      if (event.key === 'ArrowRight') change(width + 12);
      else if (event.key === 'ArrowLeft') change(width - 12);
      else if (event.key === 'Home') change(minWidth);
      else if (event.key === 'End') change(maxWidth);
      else return;
      event.preventDefault();
    }} />;
}
