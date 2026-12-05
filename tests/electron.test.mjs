import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
async function harness() {
  const handlers=new Map(), writes=[], events=new Map();
  let options, popup;
  const electron={app:{whenReady:()=>Promise.resolve(),on(){}},BrowserWindow:class {constructor(o){options=o;this.webContents={on:(name,fn)=>events.set(name,fn),setWindowOpenHandler:fn=>popup=fn};}loadFile(){}loadURL(){}},ipcMain:{handle:(name,fn)=>handlers.set(name,fn)},dialog:{showOpenDialog:async()=>({canceled:false,filePaths:['/chosen']}),showSaveDialog:async()=>({canceled:false,filePath:'/chosen/website.umbra'}),showMessageBox:async()=>({response:1})}};
  const fs={access:async()=>{throw new Error('missing');},writeFile:async(...args)=>writes.push(args),stat:async()=>({size:1}),readFile:async()=>'{"version":1}'};
  vm.runInNewContext(await readFile(new URL('../electron/main.cjs',import.meta.url),'utf8'),{require:name=>name==='electron'?electron:name==='node:fs/promises'?fs:path,__dirname:'/app/electron',process:{argv:[]}});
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
