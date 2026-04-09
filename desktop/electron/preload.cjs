const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getScannerStatus: () => ipcRenderer.invoke('scanner:get-status'),
  scanAllPages: () => ipcRenderer.invoke('scanner:scan-all-pages')
});

