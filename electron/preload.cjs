const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('umbra', {
  windowAction: action => ipcRenderer.invoke('window:action', action),
  exportFiles: files => ipcRenderer.invoke('files:export', files),
  importFolder: () => ipcRenderer.invoke('folder:import'),
  openProject: () => ipcRenderer.invoke('project:open'),
  saveFile: (kind, content) => ipcRenderer.invoke('file:save', { kind, content })
});
