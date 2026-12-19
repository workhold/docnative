const { contextBridge, ipcRenderer } = require('electron');

// Only the close handshake crosses the sandbox boundary.
contextBridge.exposeInMainWorld('docnative', {
  onClose(save) {
    const handler = async () => {
      try { await save(); ipcRenderer.send('docnative:flushed', true); }
      catch { ipcRenderer.send('docnative:flushed', false); }
    };
    ipcRenderer.on('docnative:closing', handler);
    ipcRenderer.send('docnative:ready');
    return () => ipcRenderer.removeListener('docnative:closing', handler);
  },
});
