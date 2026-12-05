import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
const folderTools=createRequire(import.meta.url)('../electron/folder.cjs');
const workspaceTools=createRequire(import.meta.url)('../electron/workspace.cjs');
async function harness() {
  const handlers=new Map(), writes=[], events=new Map();
  let options, popup;
  const electron={app:{whenReady:()=>Promise.resolve(),on(){}},BrowserWindow:class {constructor(o){options=o;this.webContents={on:(name,fn)=>events.set(name,fn),setWindowOpenHandler:fn=>popup=fn};}loadFile(){}loadURL(){}},ipcMain:{handle:(name,fn)=>handlers.set(name,fn)},dialog:{showOpenDialog:async()=>({canceled:false,filePaths:['/chosen']}),showSaveDialog:async()=>({canceled:false,filePath:'/chosen/website.umbra'}),showMessageBox:async()=>({response:1})}};
  const fs={access:async()=>{throw Object.assign(new Error('missing'),{code:'ENOENT'});},writeFile:async(...args)=>writes.push(args),stat:async()=>({size:1}),readFile:async()=>'{"version":1}'};
  vm.runInNewContext(await readFile(new URL('../electron/main.cjs',import.meta.url),'utf8'),{require:name=>name==='electron'?electron:name==='node:fs/promises'?fs:name==='./workspace.cjs'?workspaceTools:name==='./folder.cjs'?{...folderTools,ensureExportPath:async(root,name)=>path.join(root,name),readFolder:async()=>({name:'website',files:[],skipped:0})}:path,Buffer,__dirname:'/app/electron',process:{argv:[]}});
  await Promise.resolve();
  return {handlers,writes,options,popup,events,electron};
}
test('desktop is frameless with sandbox and isolated renderer', async()=>{
  const h=await harness();assert.equal(h.options.frame,false);assert.equal(h.options.webPreferences.nodeIntegration,false);assert.equal(h.options.webPreferences.contextIsolation,true);assert.equal(h.options.webPreferences.sandbox,true);assert.equal(h.popup().action,'deny');
});
test('export restricts filenames and writes all three files', async()=>{
  const h=await harness(),fn=h.handlers.get('files:export');
  await assert.rejects(()=>fn(null,{'../../bad':'oops'}));
  assert.equal(await fn(null,{'index.html':'html','styles.css':'css','script.js':'js'}),true);
  assert.deepEqual(h.writes.map(w=>w[0]),['/chosen/index.html','/chosen/styles.css','/chosen/script.js']);
});
test('save rejects unsupported content and handles cancellation', async()=>{
  const h=await harness(),fn=h.handlers.get('file:save');
  await assert.rejects(()=>fn(null,{kind:'exe',content:'bad'}));
  await assert.rejects(()=>fn(null,{kind:'html',content:42}));
  h.electron.dialog.showSaveDialog=async()=>({canceled:true});
  assert.equal(await fn(null,{kind:'html',content:'<h1>hi</h1>'}),false);assert.equal(h.writes.length,0);
});
test('export cancellation does not write files', async()=>{
  const h=await harness();h.electron.dialog.showOpenDialog=async()=>({canceled:true});assert.equal(await h.handlers.get('files:export')(null,{'index.html':'html','styles.css':'css','script.js':'js'}),false);assert.equal(h.writes.length,0);
});

test('multipage desktop export writes all pages and their source files',async()=>{
  const h=await harness();const files={'index.html':'home','about.html':'about','styles.css':'shared CSS','script.js':'shared JS','about.html.css':'local CSS','about.html.js':'local JS'};
  assert.equal(await h.handlers.get('files:export')(null,files),true);assert.equal(h.writes.length,6);
});
test('desktop export rejects traversal, wrong extensions and case collisions',async()=>{
  const h=await harness(),fn=h.handlers.get('files:export'),base={'index.html':'home','styles.css':'css','script.js':'js'};
  for(const name of ['../secret.html','/tmp/secret.js','nested/../../secret.html','file.exe','INDEX.HTML']) await assert.rejects(()=>fn(null,{...base,[name]:'bad'}));
  assert.equal(h.writes.length,0);
});

test('native folder picker cancellation leaves the current project alone',async()=>{
  const h=await harness();h.electron.dialog.showOpenDialog=async()=>({canceled:true});assert.equal(await h.handlers.get('folder:import')(null),null);
});
