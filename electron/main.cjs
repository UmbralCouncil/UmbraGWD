const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
let win;
app.whenReady().then(() => {
  win = new BrowserWindow({ width: 1520, height: 960, minWidth: 1000, minHeight: 680, frame: false, backgroundColor: '#070707', title: 'Umbra GWD', webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  win.webContents.on('will-prevent-unload', event => {
    const choice = dialog.showMessageBoxSync(win, { type: 'question', buttons: ['Keep working', 'Close'], defaultId: 0, cancelId: 0, message: 'Close Umbra GWD?', detail: 'Your latest changes are recovered locally. Save a project file to keep a portable copy.' });
    if (choice === 1) event.preventDefault();
  });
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
    if (stat.size > 10 * 1024 * 1024) throw new Error('Project exceeds 10 MB.');
    return fs.readFile(result.filePaths[0], 'utf8');
  });
  ipcMain.handle('files:export', async (_event, files) => {
    if (!files || typeof files !== 'object' || Array.isArray(files)) throw new Error('Invalid export.');
    const expected = Object.keys(files);
    // Flat filenames prevent traversal, absolute paths, and unintended file types.
    if (expected.length < 3 || expected.length > 302 || !expected.some(name => /^[a-z0-9][a-z0-9_-]*\.html?$/i.test(name)) || !expected.includes('styles.css') || !expected.includes('script.js') || new Set(expected.map(name => name.toLowerCase())).size !== expected.length || expected.some(name => !/^[a-z0-9][a-z0-9_-]*(?:\.html?)?\.(?:html?|css|js)$/i.test(name) || typeof files[name] !== 'string') || expected.reduce((size, name) => size + Buffer.byteLength(files[name], 'utf8'), 0) > 20 * 1024 * 1024) throw new Error('Invalid export.');
    const result = await dialog.showOpenDialog(win, { title: 'Choose a folder for HTML, CSS and JavaScript', properties: ['openDirectory', 'createDirectory'] });
    if (result.canceled) return false;
    const folder = result.filePaths[0];
    const existing = [];
    for (const name of expected) { try { await fs.access(path.join(folder, name)); existing.push(name); } catch {} }
    if (existing.length) {
      const overwrite = await dialog.showMessageBox(win, { type: 'question', buttons: ['Cancel', 'Replace files'], defaultId: 0, cancelId: 0, message: 'Replace existing website files?', detail: existing.join(', ') });
      if (overwrite.response !== 1) return false;
    }
    for (const name of expected) await fs.writeFile(path.join(folder, name), files[name], 'utf8');
    return true;
  });
  ipcMain.handle('file:save', async (_event, payload) => {
    if (!payload || typeof payload.content !== 'string' || payload.content.length > 20 * 1024 * 1024 || !['project', 'html'].includes(payload.kind)) throw new Error('Invalid file.');
    const html = payload.kind === 'html';
    const result = await dialog.showSaveDialog(win, { defaultPath: html ? 'index.html' : 'website.umbra', filters: [{ name: html ? 'HTML document' : 'Umbra project', extensions: [html ? 'html' : 'umbra'] }] });
    if (result.canceled) return false;
    await fs.writeFile(result.filePath, payload.content, 'utf8');
    return true;
  });
});
app.on('window-all-closed', () => app.quit());
