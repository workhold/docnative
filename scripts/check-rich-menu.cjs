// Run after pnpm desktop:prepare with pnpm exec electron scripts/check-rich-menu.cjs.
// The production CSS transform matters here, so exercise the staged renderer.
const { app, nativeTheme } = require('electron');
const assert = require('node:assert/strict');
const { mkdtempSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { install, createWindow, origin } = require('../desktop/runtime.cjs');

app.setPath('userData', mkdtempSync(path.join(os.tmpdir(), 'docnative-menu-')));
app.on('window-all-closed', () => {});

async function inspectMenu() {
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  const hover = target => target.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
  const grip = '.sk-editable > .sk-block-frame > .sk-block-gutter > .sk-grip';
  for (let i = 0; i < 100 && !document.querySelectorAll(grip)[1]; i++) await wait(100);
  const handle = document.querySelectorAll(grip)[1];
  handle.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
  hover(handle);
  await wait(500);
  const menu = document.querySelector('.sk-block-menu-portal');
  const { top, bottom, left, right } = menu.getBoundingClientRect();
  const color = selector => getComputedStyle(menu.querySelector(selector)).color;
  const tooltip = !!document.querySelector('.dn-tooltip:popover-open');
  hover(menu.querySelector('.sk-insert-trigger'));
  await wait(100);
  const submenu = document.querySelector('.sk-insert-submenu');
  const menuStyle = {
    visible: top >= 0 && left >= 0 && bottom <= innerHeight && right <= innerWidth,
    tooltip,
    background: getComputedStyle(menu).backgroundColor,
    submenuBackground: getComputedStyle(submenu).backgroundColor,
    active: color('.is-active svg'),
    danger: color('.is-danger svg'),
    iconColors: new Set(Array.from(submenu.querySelectorAll('[data-block-kind]'), icon => getComputedStyle(icon).color)).size,
  };
  document.querySelector('.sk-media-preview-button').click();
  await wait(100);
  const viewer = document.querySelector('.sk-media-lightbox');
  const appStyle = getComputedStyle(document.querySelector('.dn-app-shell'));
  return {
    ...menuStyle,
    paper: appStyle.backgroundColor,
    ink: appStyle.color,
    preview: getComputedStyle(viewer).backgroundColor,
    previewControl: getComputedStyle(viewer.querySelector('button')).color,
  };
}

app.whenReady().then(async () => {
  install(path.resolve('.desktop/app/dist'));
  const backgrounds = new Set();
  for (const [theme, width, height] of [['light', 1400, 900], ['dark', 1000, 635]]) {
    nativeTheme.themeSource = theme;
    const win = createWindow({ useContentSize: true, width, height });
    await win.loadURL(origin + '#doc/demo-plan');
    const result = await win.webContents.executeJavaScript('(' + inspectMenu.toString() + ')()');
    console.log(theme, result);
    assert.ok(result.visible && !result.tooltip);
    assert.match(result.background, /^rgb\(/);
    assert.equal(result.background, result.submenuBackground);
    assert.notEqual(result.active, result.danger);
    assert.ok(result.iconColors >= 3);
    assert.match(result.preview, /^rgb\(/);
    assert.equal(result.preview, result.paper);
    assert.equal(result.previewControl, result.ink);
    backgrounds.add(result.background);
    win.destroy();
  }
  assert.equal(backgrounds.size, 2);
  app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
