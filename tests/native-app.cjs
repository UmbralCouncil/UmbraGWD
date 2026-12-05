// Runs inside native Electron. Dialogs choose only the temporary test workspace.
const {app,BrowserWindow,dialog}=require('electron');
const fs=require('node:fs/promises');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=process.env.UMBRA_NATIVE_TEST_ROOT;
app.setPath('userData',path.join(root,'profile'));app.disableHardwareAcceleration();
dialog.showOpenDialog=async(_win,options)=>({canceled:false,filePaths:[path.join(root,/workspace|Import website/.test(options.title)?'site':'output')]});
dialog.showSaveDialog=async()=>({canceled:false,filePath:path.join(root,'saved.umbra')});dialog.showMessageBox=async()=>({response:1});
require(path.join(process.env.UMBRA_GWD_PACKAGE,'lib/umbra-gwd/electron/main.cjs'));
const deadline=setTimeout(()=>{console.error('Native workspace test timed out');app.exit(1);},40000);
app.whenReady().then(async()=>{
 try{
  const win=BrowserWindow.getAllWindows()[0];if(win.webContents.isLoading())await new Promise(resolve=>win.webContents.once('did-finish-load',resolve));
  const editor=code=>win.webContents.executeJavaScript(code);
  async function until(get,predicate){for(let i=0;i<150;i++){try{const value=await get();if(predicate(value))return value;}catch{}await new Promise(resolve=>setTimeout(resolve,50));}throw new Error('Condition timed out');}
  const frame=()=>win.webContents.mainFrame.frames.find(frame=>frame.url.startsWith('http:'));
  const originalHTML=await fs.readFile(path.join(root,'site/index.html'),'utf8');
  await editor(`document.querySelector('[data-action="import"]').click();document.querySelector('[data-action="import-folder"]').click()`);
  await until(()=>editor(`document.querySelector('#workspace-path').textContent`),value=>value===path.join(root,'site'));
  const state=await editor(`({project:JSON.parse(localStorage.getItem('umbra-project')),node:typeof require,bridge:typeof window.umbra.saveWorkspace})`);
  assert.equal(state.project.pages.length,2);assert.equal(state.node,'undefined');assert.equal(state.bridge,'function');
  assert.equal(state.project.files['index.html'],originalHTML,'Opening a folder must preserve the original HTML exactly');
  await editor(`document.querySelector('[data-action="save"]').click()`);
  await until(()=>editor(`document.querySelector('#toast').textContent`),value=>value.startsWith('Saved 0 files'));
  assert.equal(await fs.readFile(path.join(root,'site/index.html'),'utf8'),originalHTML);
  await editor(`document.querySelector('[data-mode="preview"]').click()`);
  const preview=await until(()=>frame()?.executeJavaScript(`({ready:document.body.dataset.ready,image:document.querySelector('img').naturalWidth,node:typeof require,bridge:typeof window.umbra})`),value=>value?.ready==='42:7');
  assert.ok(preview.image>0);assert.equal(preview.node,'undefined');assert.equal(preview.bridge,'undefined');
  await editor(`document.querySelector('[data-workspace-file="css/site.css"]').click();document.querySelector('#source').value='body { color: rgb(7, 8, 9); }';document.querySelector('#source').dispatchEvent(new Event('input'));document.querySelector('[data-mode="preview"]').click()`);
  await until(()=>frame()?.executeJavaScript(`getComputedStyle(document.body).color`),value=>value==='rgb(7, 8, 9)');
  assert.equal(await fs.readFile(path.join(root,'site/css/site.css'),'utf8'),'body { color: rgb(1, 2, 3); }','Unsaved preview must not write to disk');
  await editor(`document.querySelector('[data-action="save"]').click()`);
  await until(()=>fs.readFile(path.join(root,'site/css/site.css'),'utf8'),value=>value==='body { color: rgb(7, 8, 9); }');
  await assert.rejects(()=>fs.readFile(path.join(root,'site/styles.css')));
  await frame().executeJavaScript(`document.querySelector('a').click()`);
  await until(()=>editor(`document.querySelector('#active-filename').textContent`),value=>value==='docs/about.html');
  await frame().executeJavaScript(`document.querySelector('a').click()`);
  await until(()=>editor(`document.querySelector('#active-filename').textContent`),value=>value==='index.html');
  await editor(`document.querySelector('[data-mode="design"]').click()`);
  await until(()=>win.webContents.mainFrame.frames.find(frame=>frame.url==='about:srcdoc')?.executeJavaScript(`document.querySelector('h1').click();true`),Boolean);
  await until(()=>editor(`!!document.querySelector('[data-property="text"]')`),Boolean);
  await editor(`document.querySelector('[data-property="text"]').value='Edited directly in the workspace';document.querySelector('[data-property="text"]').dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('[data-action="save"]').click()`);
  const savedHTML=await until(()=>fs.readFile(path.join(root,'site/index.html'),'utf8'),value=>value.includes('Edited directly in the workspace'));
  assert.match(savedHTML,/<script type="module" src="\/js\/main.mjs"><\/script>/);assert.match(savedHTML,/name="custom" content="preserve me"/);assert.match(savedHTML,/href="\/css\/site.css"/);assert.ok(!savedHTML.includes('data-ugid'));
  await fs.writeFile(path.join(root,'site/css/site.css'),'external edit');
  await editor(`document.querySelector('[data-workspace-file="css/site.css"]').click();document.querySelector('#source').value='editor edit';document.querySelector('#source').dispatchEvent(new Event('input'));document.querySelector('[data-action="save"]').click()`);
  await until(()=>editor(`document.querySelector('#toast').textContent`),value=>value.includes('changed on disk'));
  assert.equal(await fs.readFile(path.join(root,'site/css/site.css'),'utf8'),'external edit');
  console.log('PASS native workspace: unchanged open/save, real modules + local fetch, unsaved HTTP preview, original-path CSS/HTML saves, preserved head, navigation, conflict detection and Node isolation.');
  clearTimeout(deadline);app.exit(0);
 }catch(error){console.error(error);clearTimeout(deadline);app.exit(1);}
});
