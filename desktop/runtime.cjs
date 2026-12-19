const { app, BrowserWindow, Menu, net, protocol, session } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const origin = 'app://docnative/';
protocol.registerSchemesAsPrivileged([{
  scheme: 'app',
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true },
}]);

function install(root) {
  // No local TCP listener. Only static files from this application are served.
  protocol.handle('app', async request => {
    const url = new URL(request.url);
    if (!request.url.startsWith(origin) || request.method !== 'GET') return new Response(null, { status: 403 });
    let resource;
    try { resource = decodeURIComponent(url.pathname.slice(1)) || 'index.html'; }
    catch { return new Response(null, { status: 400 }); }
    if (!/^[a-zA-Z0-9_.+@/-]+$/.test(resource) || resource.split('/').includes('..')) {
      return new Response(null, { status: 403 });
    }
    const file = path.resolve(root, resource);
    if (!file.startsWith(root + path.sep)) return new Response(null, { status: 403 });
    try {
      const response = await net.fetch(pathToFileURL(file).href);
      if (resource !== 'index.html') return response;
      const headers = new Headers(response.headers);
      headers.set('Content-Security-Policy', [
        "default-src 'self' data: blob:", "script-src 'self' 'wasm-unsafe-eval'",
        "style-src 'self' 'unsafe-inline'", "worker-src 'self' blob:",
        "connect-src 'self' data: blob: http://127.0.0.1:* http://localhost:* https://127.0.0.1:* https://localhost:*",
        "object-src 'none'", "base-uri 'none'", "form-action 'none'",
      ].join('; '));
      return new Response(response.body, { headers });
    } catch { return new Response(null, { status: 404 }); }
  });
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  const template = [
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
    { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'togglefullscreen' }] },
    { role: 'windowMenu' },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow(options = {}) {
  const win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 700, minHeight: 480, autoHideMenuBar: true,
    backgroundColor: '#fffefa', title: 'DocNative', show: false,
    ...options,
    webPreferences: {
      sandbox: true, contextIsolation: true, nodeIntegration: false, webSecurity: true,
      preload: path.join(__dirname, 'preload.cjs'), spellcheck: false,
    },
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(origin)) event.preventDefault();
  });
  win.webContents.on('will-attach-webview', event => event.preventDefault());
  return win;
}

module.exports = { install, createWindow, origin };
