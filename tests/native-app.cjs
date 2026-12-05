// Runs inside native Electron. Dialog results are fixed to a temporary test folder.
const { app, BrowserWindow, dialog } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = process.env.UMBRA_NATIVE_TEST_ROOT;
app.setPath('userData', path.join(root, 'profile'));
app.disableHardwareAcceleration();
dialog.showOpenDialog = async (_win, options) => ({ canceled: false, filePaths: [path.join(root, options.title === 'Import website folder' ? 'site' : 'output')] });
dialog.showSaveDialog = async () => ({ canceled: false, filePath: path.join(root, 'saved.umbra') });
dialog.showMessageBox = async () => ({ response: 1 });
require(path.join(process.env.UMBRA_GWD_PACKAGE, 'lib/umbra-gwd/electron/main.cjs'));
const deadline = setTimeout(() => { console.error('Native test timed out'); app.exit(1); }, 20000);
app.whenReady().then(async () => {
  try {
    const window = BrowserWindow.getAllWindows()[0];
    if (window.webContents.isLoading()) await new Promise(resolve => window.webContents.once('did-finish-load', resolve));
    await window.webContents.executeJavaScript(`document.querySelector('[data-action="import"]').click();document.querySelector('[data-action="import-folder"]').click();`);
    let state;
    for (let i = 0; i < 100; i++) {
      state = await window.webContents.executeJavaScript(`({name:document.querySelector('#project-name').value,project:JSON.parse(localStorage.getItem('umbra-project')||'null'),bridge:typeof window.umbra.importFolder,node:typeof require})`);
      if (state.name === 'site') break;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    assert.equal(state.name, 'site'); assert.equal(state.project.pages.length, 2); assert.equal(state.bridge, 'function'); assert.equal(state.node, 'undefined');
    assert.equal(state.project.assets['images/logo.svg'].mime, 'image/svg+xml');
    await window.webContents.executeJavaScript(`document.querySelector('[data-action="export"]').click();document.querySelector('[data-action="export-files"]').click();`);
    let actual;
    for (let i = 0; i < 100; i++) { actual = await fs.readFile(path.join(root, 'output/images/logo.svg')).catch(() => null); if (actual) break; await new Promise(resolve => setTimeout(resolve, 50)); }
    assert.deepEqual(actual, await fs.readFile(path.join(root, 'site/images/logo.svg')));
    assert.match(await fs.readFile(path.join(root, 'output/docs/about.html'), 'utf8'), /Nested native page/);
    await window.webContents.executeJavaScript(`document.querySelector('[data-action="save"]').click();`);
    let saved;
    for (let i = 0; i < 100; i++) { const raw=await fs.readFile(path.join(root, 'saved.umbra'), 'utf8').catch(() => null); if(raw){saved=JSON.parse(raw);break;}await new Promise(resolve => setTimeout(resolve, 50)); }
    assert.equal(saved.assets['images/logo.svg'].data, state.project.assets['images/logo.svg'].data);
    console.log('PASS native Electron folder IPC → editor → nested binary export → portable save; Node integration disabled.');
    clearTimeout(deadline); app.exit(0);
  } catch (error) { console.error(error); clearTimeout(deadline); app.exit(1); }
});
