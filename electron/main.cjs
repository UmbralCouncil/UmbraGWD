const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const { readFolder, prepareExport, ensureExportPath } = require('./folder.cjs');
const { Workspace } = require('./workspace.cjs');
const workspace = new Workspace();
let win;
app.whenReady().then(() => {
  win = new BrowserWindow({ width: 1520, height: 960, minWidth: 1000, minHeight: 680, frame: false, backgroundColor: '#070707', title: 'Umbra GWD', webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  win.webContents.on('will-prevent-unload', event => {
    const choice = dialog.showMessageBoxSync(win, { type: 'question', buttons: ['Keep working', 'Close'], defaultId: 0, cancelId: 0, message: 'Close Umbra GWD?', detail: 'Your latest changes are recovered locally. Save a project file to keep a portable copy.' });
    if (choice === 1) event.preventDefault();
  });
  const previewNavigation=(url,isMainFrame)=>{
    if(isMainFrame||!workspace.origin||!url.startsWith(workspace.origin))return;
    try{const target=new URL(url);let name=decodeURIComponent(target.pathname.slice(1));if(!name||name.endsWith('/'))name+='index.html';win.webContents.send('preview:navigated',{path:name,hash:target.hash});}catch{}
  };
  win.webContents.on('did-frame-navigate',(_event,url,_code,_text,isMainFrame)=>previewNavigation(url,isMainFrame));
  win.webContents.on('did-navigate-in-page',(_event,url,isMainFrame)=>previewNavigation(url,isMainFrame));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', event => event.preventDefault());
  if (process.argv.includes('--dev')) win.loadURL('http://127.0.0.1:5173');
  else win.loadFile(path.join(__dirname, '../dist/index.html'));
  ipcMain.handle('window:action', (_event, action) => {
    if (action === 'minimize') win.minimize();
    if (action === 'maximize') win.isMaximized() ? win.unmaximize() : win.maximize();
    if (action === 'close') win.close();
  });
  ipcMain.handle('project:open', async () => {
    const result = await dialog.showOpenDialog(win, { properties: ['openFile'], filters: [{ name: 'Umbra project', extensions: ['umbra'] }] });
    if (result.canceled) return null;
    const stat = await fs.stat(result.filePaths[0]);
    if (stat.size > 64 * 1024 * 1024) throw new Error('Project exceeds 64 MB.');
    return fs.readFile(result.filePaths[0], 'utf8');
  });
  ipcMain.handle('workspace:open', async () => {
    const result = await dialog.showOpenDialog(win, { title: 'Open workspace folder', properties: ['openDirectory'] });
    if (result.canceled) return null;
    return workspace.open(result.filePaths[0]);
  });
  ipcMain.handle('workspace:reload', async (_event,id) => {
    if(!workspace.root || id!==workspace.id)throw new Error('Workspace is no longer open.');
    return workspace.open(workspace.root);
  });
  ipcMain.handle('workspace:save', (_event,files,id) => workspace.save(files,id));
  ipcMain.handle('preview:update', (_event,files,id) => workspace.preview(files,id));
  ipcMain.handle('folder:import', async () => {
    const result = await dialog.showOpenDialog(win, { title: 'Import website folder', properties: ['openDirectory'] });
    if (result.canceled) return null;
    return readFolder(result.filePaths[0]);
  });
  ipcMain.handle('files:export', async (_event, files) => {
    const output = prepareExport(files);
    const result = await dialog.showOpenDialog(win, { title: 'Choose a folder for HTML, CSS and JavaScript', properties: ['openDirectory', 'createDirectory'] });
    if (result.canceled) return false;
    const folder = result.filePaths[0];
    const existing = [];
    for (const { name } of output) { const target = await ensureExportPath(folder, name); try { await fs.access(target); existing.push(name); } catch (error) { if (error.code !== 'ENOENT') throw error; } }
    if (existing.length) {
      const overwrite = await dialog.showMessageBox(win, { type: 'question', buttons: ['Cancel', 'Replace files'], defaultId: 0, cancelId: 0, message: 'Replace existing website files?', detail: existing.join(', ') });
      if (overwrite.response !== 1) return false;
    }
    for (const { name, data } of output) { const target = await ensureExportPath(folder, name, true); await fs.writeFile(target, data, { flag: 'w' }); }
    return true;
  });
  ipcMain.handle('file:save', async (_event, payload) => {
    if (!payload || typeof payload.content !== 'string' || Buffer.byteLength(payload.content, 'utf8') > 64 * 1024 * 1024 || !['project', 'html'].includes(payload.kind)) throw new Error('Invalid file.');
    const html = payload.kind === 'html';
    const result = await dialog.showSaveDialog(win, { defaultPath: html ? 'index.html' : 'website.umbra', filters: [{ name: html ? 'HTML document' : 'Umbra project', extensions: [html ? 'html' : 'umbra'] }] });
    if (result.canceled) return false;
    await fs.writeFile(result.filePath, payload.content, 'utf8');
    return true;
  });
});
app.on('window-all-closed', () => app.quit());
