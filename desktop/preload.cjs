const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('docnative', {
  chooseFolder: () => ipcRenderer.invoke('docnative:choose-folder'),
  releaseFolder: id => ipcRenderer.invoke('docnative:release-folder', id),
  sealPassword: (account, password) => ipcRenderer.invoke('docnative:seal-dav', account, password),
  startBackup: (id, target, size) => ipcRenderer.invoke('docnative:backup-start', id, target, size),
  writeBackup: (id, bytes) => ipcRenderer.invoke('docnative:backup-write', id, bytes),
  endBackup: (id, publish) => ipcRenderer.invoke('docnative:backup-end', id, publish),
  listBackups: target => ipcRenderer.invoke('docnative:backup-list', target),
  readBackup: (id, target, filename) => ipcRenderer.invoke('docnative:backup-read', id, target, filename),
  stopBackupRead: id => ipcRenderer.invoke('docnative:backup-stop', id),
  protectVisionKey: (target, secret) => ipcRenderer.invoke('docnative:seal', target, secret),
  describeImage: (id, request) => ipcRenderer.invoke('docnative:vision', id, request),
  cancelVision: id => ipcRenderer.send('docnative:cancel-vision', id),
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
