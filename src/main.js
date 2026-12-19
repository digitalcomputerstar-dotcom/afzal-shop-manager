'use strict';
const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron');
const fs = require('fs');
const path = require('path');

let mainWindow = null;

function dataFile() { return path.join(app.getPath('userData'), 'afzal-shop-data.json'); }
function backupDir() { return path.join(app.getPath('userData'), 'backups'); }

function atomicWrite(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, file);
}

function autoBackup(text) {
  try {
    const dir = backupDir();
    fs.mkdirSync(dir, { recursive: true });
    const today = new Date().toISOString().slice(0, 10);
    const file = path.join(dir, 'backup-' + today + '.json');
    if (!fs.existsSync(file)) atomicWrite(file, text);
    const files = fs.readdirSync(dir).filter((f) => /^backup-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
    while (files.length > 7) {
      const old = files.shift();
      try { fs.unlinkSync(path.join(dir, old)); } catch (e) { /* ignore */ }
    }
  } catch (e) { /* backup failure must not break saving */ }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1320, height: 860, minWidth: 1024, minHeight: 640,
    title: 'Afzal Shop Manager',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  Menu.setApplicationMenu(null);
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://')) event.preventDefault();
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

ipcMain.handle('data:load', () => {
  try {
    const file = dataFile();
    if (!fs.existsSync(file)) return null;
    return fs.readFileSync(file, 'utf8');
  } catch (e) { return null; }
});

ipcMain.handle('data:save', (_event, text) => {
  if (typeof text !== 'string' || text.length > 50 * 1024 * 1024) throw new Error('Invalid data');
  JSON.parse(text); // validate before writing
  atomicWrite(dataFile(), text);
  autoBackup(text);
  return true;
});

ipcMain.handle('backup:export', async (_event, text) => {
  const stamp = new Date().toISOString().slice(0, 10);
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Export backup',
    defaultPath: 'afzal-shop-backup-' + stamp + '.json',
    filters: [{ name: 'JSON backup', extensions: ['json'] }]
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  atomicWrite(result.filePath, String(text));
  return { canceled: false, filePath: result.filePath };
});

ipcMain.handle('backup:import', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Import backup',
    properties: ['openFile'],
    filters: [{ name: 'JSON backup', extensions: ['json'] }]
  });
  if (result.canceled || !result.filePaths.length) return { canceled: true };
  const text = fs.readFileSync(result.filePaths[0], 'utf8');
  JSON.parse(text);
  return { canceled: false, text, filePath: result.filePaths[0] };
});

ipcMain.handle('file:saveText', async (_event, payload) => {
  const name = String((payload && payload.name) || 'export.csv').replace(/[\\/:*?"<>|]/g, '_');
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Save file', defaultPath: name,
    filters: [{ name: 'CSV', extensions: ['csv'] }, { name: 'All files', extensions: ['*'] }]
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  fs.writeFileSync(result.filePath, String(payload.text || ''), 'utf8');
  return { canceled: false, filePath: result.filePath };
});

ipcMain.handle('backup:info', () => {
  try {
    const dir = backupDir();
    if (!fs.existsSync(dir)) return { count: 0, latest: null, folder: dir };
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
    let latest = null;
    if (files.length) {
      const f = files[files.length - 1];
      latest = { name: f, modified: fs.statSync(path.join(dir, f)).mtime.toISOString() };
    }
    return { count: files.length, latest, folder: dir };
  } catch (e) { return { count: 0, latest: null, folder: backupDir() }; }
});
