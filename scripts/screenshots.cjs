// Render the desktop app in a fresh, isolated Chromium profile. No user data
// or development-only renderer is used to produce documentation screenshots.
const { app, nativeTheme } = require('electron');
const { mkdtempSync, mkdirSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { install, createWindow, origin } = require('../desktop/runtime.cjs');

const temp = mkdtempSync(path.join(os.tmpdir(), 'docnative-gallery-'));
app.setPath('userData', temp);
app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
const output = path.resolve('docs/images');
mkdirSync(output, { recursive: true });

app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  nativeTheme.themeSource = 'light';
  install(path.resolve('.desktop/app/dist'));
  let errors = 0;
  for (const [doc, name] of [
    ['demo-plan', 'workspace'], ['demo-setup', 'markdown'], ['demo-checklist', 'spreadsheet'],
    ['demo-flow', 'canvas'], ['demo-brief', 'slides'],
  ]) {
    const win = createWindow({ useContentSize: true, width: name === 'spreadsheet' ? 1600 : 1340, height: 900 });
    win.webContents.on('console-message', (details) => {
      if (details.level === 'error' && !details.message.startsWith('Warning: Parameter not found:')) { errors++; console.error(name, details.message.slice(0, 400)); }
    });
    win.webContents.on('render-process-gone', () => { errors++; });
    await win.loadURL(origin + '#doc/' + doc);
    await new Promise(resolve => setTimeout(resolve, doc === 'demo-plan' ? 4400 : 2400));
    const shot = await win.webContents.capturePage();
    if (shot.isEmpty()) throw Error('Empty capture for ' + doc);
    writeFileSync(path.join(output, name + '.png'), shot.toPNG());
    console.log(name, win.getTitle(), shot.getSize());
    win.destroy();
  }
  app.exit(errors ? 1 : 0);
}).catch(error => { console.error(error); app.exit(1); });
