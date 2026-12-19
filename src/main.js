'use strict';
const { app, BrowserWindow, ipcMain, dialog, Menu } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const backupCrypto = require('./backupCrypto');
const B = require('./backupUtils');

let mainWindow = null;

const LOCAL_BACKUP_KEEP = 30;
const EXTERNAL_BACKUP_KEEP = 30;

function dataFile() { return path.join(app.getPath('userData'), 'afzal-shop-data.json'); }
function backupDir() { return path.join(app.getPath('userData'), 'backups'); }
/* Backup settings live apart from shop data so the chosen backup folder
   survives a data reset/import and is never inside the backup itself. */
function configFile() { return path.join(app.getPath('userData'), 'afzal-shop-config.json'); }

function atomicWrite(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, file);
}

/* ---------- Config (backup folder + backup status) ---------- */
function readConfig() {
  try {
    const parsed = JSON.parse(fs.readFileSync(configFile(), 'utf8'));
    return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
  } catch (e) { return {}; }
}
function writeConfig(patch) {
  const next = Object.assign({}, readConfig(), patch);
  try { atomicWrite(configFile(), JSON.stringify(next, null, 2)); } catch (e) { /* non-fatal */ }
  return next;
}

/* ---------- Local auto-backups (last 30 days, on this PC) ---------- */
function autoBackup(text) {
  try {
    const dir = backupDir();
    fs.mkdirSync(dir, { recursive: true });
    /* Today's file always holds today's latest saved state. */
    atomicWrite(path.join(dir, B.localBackupName()), text);
    B.filesToPrune(fs.readdirSync(dir), LOCAL_BACKUP_KEEP, B.LOCAL_BACKUP_RE)
      .forEach((old) => { try { fs.unlinkSync(path.join(dir, old)); } catch (e) { /* ignore */ } });
  } catch (e) { /* backup failure must not break saving */ }
}
function localBackupInfo() {
  try {
    const dir = backupDir();
    if (!fs.existsSync(dir)) return { count: 0, latest: null, folder: dir };
    const files = fs.readdirSync(dir).filter((f) => B.LOCAL_BACKUP_RE.test(f)).sort();
    let latest = null;
    if (files.length) {
      const f = files[files.length - 1];
      latest = { name: f, modified: fs.statSync(path.join(dir, f)).mtime.toISOString() };
    }
    return { count: files.length, latest, folder: dir };
  } catch (e) { return { count: 0, latest: null, folder: backupDir() }; }
}

/* ---------- External backup folder (Google Drive / OneDrive / USB) ----------
   Plain JSON copies inside the folder the user chose: that folder is
   protected by their own Google/Microsoft account or physical USB.
   We deliberately do NOT store a backup password to encrypt these
   automatically; password-encrypted export is a manual option instead. */
let lastExternalHash = '';
let lastExternalFolder = '';

function folderInfo() {
  const cfg = readConfig();
  const folder = cfg.backupFolder || null;
  let exists = false;
  if (folder) {
    try { exists = fs.statSync(folder).isDirectory(); } catch (e) { exists = false; }
  }
  return {
    folder,
    exists,
    lastExternalBackupAt: cfg.lastExternalBackupAt || null,
    lastExternalStatus: cfg.lastExternalStatus || null,
    lastExportAt: cfg.lastExportAt || null,
    local: localBackupInfo()
  };
}

/* Write dated + latest copies to the external folder.
   Never throws: returns {configured, ok, error, at}. */
function writeExternalBackup(text, force) {
  const cfg = readConfig();
  const folder = cfg.backupFolder || null;
  const at = new Date().toISOString();
  if (!folder) return { configured: false, ok: false, error: 'No backup folder set.', at };
  const hash = crypto.createHash('sha256').update(text).digest('hex');
  if (!force && hash === lastExternalHash && folder === lastExternalFolder &&
      cfg.lastExternalStatus && cfg.lastExternalStatus.ok) {
    return { configured: true, ok: true, error: null, at: cfg.lastExternalBackupAt || at, skipped: true };
  }
  try {
    let isDir = false;
    try { isDir = fs.statSync(folder).isDirectory(); } catch (e) { isDir = false; }
    if (!isDir) {
      throw new Error('Backup folder not found (drive unplugged or Google Drive not running?): ' + folder);
    }
    atomicWrite(path.join(folder, B.externalBackupName()), text);
    atomicWrite(path.join(folder, B.EXTERNAL_LATEST_NAME), text);
    B.filesToPrune(fs.readdirSync(folder), EXTERNAL_BACKUP_KEEP, B.EXTERNAL_BACKUP_RE)
      .forEach((old) => { try { fs.unlinkSync(path.join(folder, old)); } catch (e) { /* ignore */ } });
    lastExternalHash = hash;
    lastExternalFolder = folder;
    writeConfig({ lastExternalBackupAt: at, lastExternalStatus: { ok: true, error: null, at } });
    return { configured: true, ok: true, error: null, at };
  } catch (e) {
    const error = e && e.message ? e.message : String(e);
    writeConfig({ lastExternalStatus: { ok: false, error, at } });
    return { configured: true, ok: false, error, at };
  }
}

function readCurrentDataText() {
  const file = dataFile();
  if (!fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, 'utf8');
  return B.isValidShopDataText(text) ? text : null;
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

/* Load shop data. Returns null on true first run, otherwise
   {text, recovered:{name,date}|null, corrupt:boolean}.
   If the main file is missing/corrupt but a valid local auto-backup
   exists, the newest valid backup is restored automatically. */
ipcMain.handle('data:load', () => {
  const file = dataFile();
  let mainText = null;
  let corrupt = false;
  try {
    if (fs.existsSync(file)) {
      mainText = fs.readFileSync(file, 'utf8');
      if (!B.isValidShopDataText(mainText)) { corrupt = true; mainText = null; }
    }
  } catch (e) { corrupt = true; mainText = null; }
  if (mainText) return { text: mainText, recovered: null, corrupt: false };

  /* Try recovery from local auto-backups (newest valid first). */
  try {
    const dir = backupDir();
    if (fs.existsSync(dir)) {
      const candidates = fs.readdirSync(dir)
        .filter((f) => B.LOCAL_BACKUP_RE.test(f))
        .map((f) => {
          const full = path.join(dir, f);
          let text = null, modified = '';
          try { text = fs.readFileSync(full, 'utf8'); } catch (e) { /* skip */ }
          try { modified = fs.statSync(full).mtime.toISOString(); } catch (e) { /* skip */ }
          return { name: f, text, modified };
        });
      const recovered = B.selectRecoveryBackup(candidates);
      if (recovered) {
        if (corrupt) {
          /* Keep the damaged file aside instead of destroying it. */
          try {
            fs.renameSync(file, file.replace(/\.json$/,
              '.corrupt-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json'));
          } catch (e) { /* ignore */ }
        }
        try { atomicWrite(file, recovered.text); } catch (e) { /* still return text */ }
        return {
          text: recovered.text,
          recovered: { name: recovered.name, date: recovered.date },
          corrupt
        };
      }
    }
  } catch (e) { /* fall through */ }

  if (!corrupt && !fs.existsSync(file)) return null; // true first run
  if (corrupt) {
    /* Preserve the damaged file; a fresh save must not destroy it. */
    try {
      fs.renameSync(file, file.replace(/\.json$/,
        '.corrupt-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json'));
    } catch (e) { /* ignore */ }
  }
  return { text: null, recovered: null, corrupt: true };
});

ipcMain.handle('data:save', (_event, text) => {
  if (typeof text !== 'string' || text.length > 50 * 1024 * 1024) throw new Error('Invalid data');
  if (!B.isValidShopDataText(text)) throw new Error('Invalid data');
  atomicWrite(dataFile(), text);
  autoBackup(text);
  /* External copy must never fail the save itself. */
  const external = writeExternalBackup(text, false);
  return { ok: true, external };
});

/* ---------- External backup folder IPC ---------- */
ipcMain.handle('backup:chooseFolder', async () => {
  const cfg = readConfig();
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Choose backup folder (Google Drive / OneDrive / USB)',
    defaultPath: cfg.backupFolder || undefined,
    properties: ['openDirectory', 'createDirectory']
  });
  if (result.canceled || !result.filePaths.length) {
    return { canceled: true, info: folderInfo(), external: null };
  }
  writeConfig({ backupFolder: result.filePaths[0], lastExternalStatus: null });
  lastExternalHash = '';
  /* Back up current data immediately so setup is complete in one step. */
  const text = readCurrentDataText();
  const external = text ? writeExternalBackup(text, true) : null;
  return { canceled: false, info: folderInfo(), external };
});

ipcMain.handle('backup:folderInfo', () => folderInfo());

ipcMain.handle('backup:now', () => {
  const cfg = readConfig();
  if (!cfg.backupFolder) {
    return { ok: false, error: 'No backup folder set. Choose one first.', info: folderInfo() };
  }
  const text = readCurrentDataText();
  if (!text) return { ok: false, error: 'No saved shop data to back up yet.', info: folderInfo() };
  const external = writeExternalBackup(text, true);
  return { ok: external.ok, error: external.error, external, info: folderInfo() };
});

ipcMain.handle('backup:clearFolder', () => {
  writeConfig({ backupFolder: null, lastExternalStatus: null });
  lastExternalHash = '';
  lastExternalFolder = '';
  return { info: folderInfo() };
});

/* ---------- Manual export / import (plain + encrypted) ---------- */
ipcMain.handle('backup:export', async (_event, text) => {
  const stamp = B.dateStamp();
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Export backup',
    defaultPath: 'afzal-shop-backup-' + stamp + '.json',
    filters: [{ name: 'JSON backup', extensions: ['json'] }]
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  atomicWrite(result.filePath, String(text));
  writeConfig({ lastExportAt: new Date().toISOString() });
  return { canceled: false, filePath: result.filePath, info: folderInfo() };
});

ipcMain.handle('backup:exportEncrypted', async (_event, payload) => {
  const text = payload && payload.text;
  const password = payload && payload.password;
  if (!B.isValidShopDataText(String(text || ''))) throw new Error('Invalid data');
  /* Throws a clear error if the password is too short. */
  const envelope = backupCrypto.encryptText(String(text), String(password || ''));
  const stamp = B.dateStamp();
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Export encrypted backup',
    defaultPath: 'afzal-shop-backup-' + stamp + '.afzalbackup',
    filters: [{ name: 'Encrypted Afzal backup', extensions: ['afzalbackup'] }]
  });
  if (result.canceled || !result.filePath) return { canceled: true };
  atomicWrite(result.filePath, envelope);
  writeConfig({ lastExportAt: new Date().toISOString() });
  return { canceled: false, filePath: result.filePath, info: folderInfo() };
});

ipcMain.handle('backup:import', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Import backup',
    properties: ['openFile'],
    filters: [
      { name: 'Afzal Shop Manager backup', extensions: ['json', 'afzalbackup'] },
      { name: 'All files', extensions: ['*'] }
    ]
  });
  if (result.canceled || !result.filePaths.length) return { canceled: true };
  const text = fs.readFileSync(result.filePaths[0], 'utf8');
  if (backupCrypto.isEncryptedBackup(text)) {
    /* Renderer asks for the password, then calls backup:decrypt. */
    return { canceled: false, encrypted: true, text, filePath: result.filePaths[0] };
  }
  if (!B.isValidShopDataText(text)) {
    throw new Error('This does not look like an Afzal Shop Manager backup.');
  }
  return { canceled: false, encrypted: false, text, filePath: result.filePaths[0] };
});

ipcMain.handle('backup:decrypt', (_event, payload) => {
  const text = backupCrypto.decryptText(
    String((payload && payload.text) || ''),
    String((payload && payload.password) || ''));
  if (!B.isValidShopDataText(text)) {
    throw new Error('Decrypted file does not look like shop data.');
  }
  return { text };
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

ipcMain.handle('backup:info', () => localBackupInfo());

/* ---------- Save as PDF (from the in-app print preview) ----------
   Renders only the document in a hidden window with the app stylesheet,
   so the PDF matches the preview/print output and never includes the
   app UI or the preview modal. */
ipcMain.handle('print:savePdf', async (_event, payload) => {
  const html = String((payload && payload.html) || '');
  if (!html || html.length > 20 * 1024 * 1024) throw new Error('Nothing to save.');
  const narrow = !!(payload && payload.narrow);
  const base = String((payload && payload.title) || 'document')
    .replace(/[\\/:*?"<>|]/g, '_').trim() || 'document';
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Save as PDF',
    defaultPath: base + '.pdf',
    filters: [{ name: 'PDF', extensions: ['pdf'] }]
  });
  if (result.canceled || !result.filePath) return { canceled: true };

  let css = '';
  try { css = fs.readFileSync(path.join(__dirname, 'styles.css'), 'utf8'); } catch (e) { /* plain */ }
  const doc = '<!DOCTYPE html><html><head><meta charset="UTF-8"><style>' + css +
    'body{margin:0;background:#fff}' +
    '.print-page{box-shadow:none;margin:0;width:auto;max-width:none;padding:0}' +
    '.print-page.narrow{width:72mm}' +
    '</style></head><body><div class="print-page' + (narrow ? ' narrow' : '') + '">' +
    html + '</div></body></html>';
  const tmpFile = path.join(app.getPath('temp'),
    'afzal-shop-print-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '.html');
  fs.writeFileSync(tmpFile, doc, 'utf8');
  const win = new BrowserWindow({
    show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  try {
    await win.loadFile(tmpFile);
    const pdf = await win.webContents.printToPDF({
      printBackground: true,
      pageSize: narrow ? { width: 80000, height: 297000 } : 'A4',
      margins: narrow
        ? { marginType: 'custom', top: 0.15, bottom: 0.15, left: 0.15, right: 0.15 }
        : { marginType: 'custom', top: 0.35, bottom: 0.35, left: 0.35, right: 0.35 }
    });
    fs.writeFileSync(result.filePath, pdf);
    return { canceled: false, filePath: result.filePath };
  } finally {
    if (!win.isDestroyed()) win.close();
    try { fs.unlinkSync(tmpFile); } catch (e) { /* ignore */ }
  }
});
