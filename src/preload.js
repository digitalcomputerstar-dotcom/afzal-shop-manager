'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('shopApi', {
  loadData: () => ipcRenderer.invoke('data:load'),
  saveData: (text) => ipcRenderer.invoke('data:save', text),
  exportBackup: (text) => ipcRenderer.invoke('backup:export', text),
  importBackup: () => ipcRenderer.invoke('backup:import'),
  saveTextFile: (name, text) => ipcRenderer.invoke('file:saveText', { name, text }),
  backupInfo: () => ipcRenderer.invoke('backup:info')
});
