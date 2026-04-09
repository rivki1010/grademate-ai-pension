const path = require('path');
const { app, BrowserWindow, ipcMain } = require('electron');
const { installScannerBridge } = require('./scannerBridge.cjs');

const DEV_URL = process.env.ELECTRON_RENDERER_URL || 'http://localhost:3000';

const createWindow = async () => {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  const isDev = process.env.ELECTRON_DEV === '1';
  if (isDev) {
    await win.loadURL(DEV_URL);
  } else {
    await win.loadFile(path.join(__dirname, '..', '..', 'dist', 'index.html'));
  }
};

app.whenReady().then(async () => {
  installScannerBridge(ipcMain);
  await createWindow();

  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) await createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

