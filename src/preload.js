'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('shopApi', {
  loadData: () => ipcRenderer.invoke('data:load'),
  saveData: (text) => ipcRenderer.invoke('data:save', text),
  exportBackup: (text) => ipcRenderer.invoke('backup:export', text),
  exportEncryptedBackup: (text, password) =>
    ipcRenderer.invoke('backup:exportEncrypted', { text, password }),
  importBackup: () => ipcRenderer.invoke('backup:import'),
  decryptBackup: (text, password) =>
    ipcRenderer.invoke('backup:decrypt', { text, password }),
  chooseBackupFolder: () => ipcRenderer.invoke('backup:chooseFolder'),
  backupFolderInfo: () => ipcRenderer.invoke('backup:folderInfo'),
  backupNow: () => ipcRenderer.invoke('backup:now'),
  clearBackupFolder: () => ipcRenderer.invoke('backup:clearFolder'),
  saveTextFile: (name, text) => ipcRenderer.invoke('file:saveText', { name, text }),
  backupInfo: () => ipcRenderer.invoke('backup:info'),
  savePdf: (html, title, narrow) =>
    ipcRenderer.invoke('print:savePdf', { html, title, narrow: !!narrow })
});
