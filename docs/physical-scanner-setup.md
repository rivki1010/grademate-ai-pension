Physical Scanner Setup (Electron + Windows WIA)
==============================================

This project now includes an Electron scanner bridge:
- `desktop/electron/preload.cjs`
- `desktop/electron/scannerBridge.cjs`

What it does:
- Exposes `window.electronAPI.getScannerStatus()`
- Exposes `window.electronAPI.scanAllPages()`
- Uses Windows WIA COM from PowerShell to acquire a scan image from a real scanner.

Wire it into your Electron main process:
```js
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const { installScannerBridge } = require('./desktop/electron/scannerBridge.cjs');

app.whenReady().then(() => {
  installScannerBridge(ipcMain);

  const win = new BrowserWindow({
    webPreferences: {
      preload: path.join(__dirname, 'desktop/electron/preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.loadURL('http://localhost:3000');
});
```

Notes:
- Browser mode (plain web) cannot access physical scanners directly. It falls back to file picker.
- Current bridge acquires one scan per invocation via WIA dialog.
- For high-volume ADF batch scanning, you can later replace the PowerShell body with a TWAIN/WIA SDK or NAPS2 CLI flow while keeping the same API contract.
