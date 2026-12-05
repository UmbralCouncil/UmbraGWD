const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('umbra', {
  windowAction: action => ipcRenderer.invoke('window:action', action),
  exportFiles: files => ipcRenderer.invoke('files:export', files),
  onPreviewNavigation: callback => { ipcRenderer.on('preview:navigated', (_event,value) => callback(value)); },
  openWorkspace: () => ipcRenderer.invoke('workspace:open'),
  reloadWorkspace: id => ipcRenderer.invoke('workspace:reload', id),
  saveWorkspace: (files,id) => ipcRenderer.invoke('workspace:save', files,id),
  preview: (files,id) => ipcRenderer.invoke('preview:update', files,id),
  importFolder: () => ipcRenderer.invoke('folder:import'),
  openProject: () => ipcRenderer.invoke('project:open'),
  saveFile: (kind, content) => ipcRenderer.invoke('file:save', { kind, content })
});
