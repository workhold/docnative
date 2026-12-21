const { app, dialog, ipcMain, safeStorage } = require('electron');
const { installBackup } = require('./backup.cjs');
const { installVision } = require('./vision.cjs');
const path = require('node:path');
const { install, createWindow, origin } = require('./runtime.cjs');

app.setName('DocNative');
app.setPath('userData', path.join(app.getPath('appData'), 'DocNative'));
let main;
let quitting = false;
function open() {
  if (main) {
    if (main.isMinimized()) main.restore();
    main.show();
    main.focus();
    return;
  }
  const win = main = createWindow();
  let ready = false;
  let closing = false;
  const onReady = event => { if (event.sender === win.webContents) ready = true; };
  const flushed = (event, ok) => {
    if (!closing || event.sender !== win.webContents) return;
    closing = false;
    if (!ok) { quitting = false; win.show(); return; }
    ready = false;
    win.close();
    if (quitting) app.quit();
  };
  ipcMain.on('docnative:ready', onReady);
  ipcMain.on('docnative:flushed', flushed);
  win.on('close', event => {
    if (!ready || win.webContents.isCrashed()) return;
    event.preventDefault();
    if (!closing) {
      closing = true;
      win.webContents.send('docnative:closing');
    }
  });
  win.once('closed', () => {
    ipcMain.off('docnative:ready', onReady);
    ipcMain.off('docnative:flushed', flushed);
    main = undefined;
  });
  win.once('ready-to-show', () => win.show());
  win.loadURL(origin);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (app.isReady()) open(); });
  app.on('before-quit', () => { quitting = true; });
  app.whenReady().then(() => {
    install(path.join(__dirname, '..', 'dist'));
    installVision({ ipcMain, safeStorage, origin, getWindow: () => main, api: require('./vision-api.cjs') });
    installBackup({ ipcMain, dialog, safeStorage, origin, getWindow: () => main,
      userData: app.getPath('userData'), api: require('./webdav.cjs') });
    open();
    app.on('activate', open);
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
