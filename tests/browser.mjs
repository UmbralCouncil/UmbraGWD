// Dependency-free Chromium smoke test. Run after npm run build.
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
await mkdir('test-results',{recursive:true});
const profile=await mkdtemp(path.join(tmpdir(),'umbra-browser-'));
const browser=spawn(process.env.CHROMIUM_PATH||'chromium',['--headless','--no-sandbox','--disable-gpu','--allow-file-access-from-files','--remote-debugging-pipe',`--user-data-dir=${profile}`],{stdio:['ignore','ignore','pipe','pipe','pipe']});
let seq=0,buffer='',errorLog='',sessionId;const pending=new Map();
browser.stderr.on('data',d=>errorLog+=d.toString());
function failPending(error){for(const p of pending.values()){clearTimeout(p.timer);p.reject(error);}pending.clear();}
browser.on('error',failPending);
browser.on('exit',code=>failPending(new Error(`Chromium exited (${code}). ${errorLog}`)));
for(const stream of [browser.stdio[3],browser.stdio[4]])stream.on('error',error=>failPending(new Error(`Chromium pipe failed: ${error.message}. ${errorLog}`)));
browser.stdio[4].on('data',data=>{buffer+=data;let end;while((end=buffer.indexOf('\0'))>=0){const msg=JSON.parse(buffer.slice(0,end));buffer=buffer.slice(end+1);if(msg.id){const p=pending.get(msg.id);pending.delete(msg.id);if(p){clearTimeout(p.timer);msg.error?p.reject(new Error(JSON.stringify(msg.error))):p.resolve(msg.result);}}}});
function send(method,params={},target=sessionId){const id=++seq;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(id);reject(new Error(`Chromium timed out: ${method}\n${errorLog}`));},10000);pending.set(id,{resolve,reject,timer});browser.stdio[3].write(JSON.stringify({id,method,params,...(target?{sessionId:target}:{})})+'\0');});}
async function evaluate(expression){const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(JSON.stringify(r.exceptionDetails));return r.result.value;}
async function until(expression){for(let i=0;i<50;i++){if(await evaluate(expression))return;await new Promise(r=>setTimeout(r,100));}throw new Error(`Condition failed: ${expression}`);}
try{
 const target=await send('Target.createTarget',{url:'about:blank'});sessionId=(await send('Target.attachToTarget',{targetId:target.targetId,flatten:true})).sessionId;
 await send('Page.enable');await send('Runtime.enable');await send('Emulation.setDeviceMetricsOverride',{width:1520,height:960,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:pathToFileURL(path.resolve('dist/index.html')).href});
 await until(`!!document.querySelector('[data-element="heading"]')`);
 await evaluate(`window.exportsCaptured=null;window.umbra={saveFile:async(k,c)=>{window.savedProject=c;return true;},exportFiles:async f=>{window.exportsCaptured=f;return true;}}`);
 await evaluate(`document.querySelector('[data-element="heading"]').click()`);
 await until(`document.querySelector('#selection-status').textContent.includes('h2')`);
 await evaluate(`const input=document.querySelector('[data-property="text"]');input.value='Browser-tested heading';input.dispatchEvent(new Event('change',{bubbles:true}))`);
 await evaluate(`document.querySelector('[data-mode="code"]').click()`);
 assert.ok((await evaluate(`document.querySelector('#source').value`)).includes('Browser-tested heading'));
 await evaluate(`document.querySelector('[data-action="undo"]').click()`);
 assert.ok(!(await evaluate(`document.querySelector('#source').value`)).includes('Browser-tested heading'));
 await evaluate(`document.querySelector('[data-action="redo"]').click()`);
 assert.ok((await evaluate(`document.querySelector('#source').value`)).includes('Browser-tested heading'));
 await evaluate(`document.querySelector('[data-language="js"]').click();const source=document.querySelector('#source');source.value='document.body.dataset.tested = "yes";';source.dispatchEvent(new Event('input'))`);
 await evaluate(`document.querySelector('[data-action="export"]').click();document.querySelector('[data-action="export-files"]').click()`);
 await until('window.exportsCaptured !== null');const files=await evaluate('window.exportsCaptured');assert.equal(files['script.js'],'document.body.dataset.tested = "yes";');assert.match(files['index.html'],/Browser-tested heading/);assert.ok(!files['index.html'].includes('data-ugid'));assert.ok(files['styles.css'].length>100);
 // Exercise the actual file-input change path with files selected through Chromium.
 const importHTML='<!doctype html><html><head><title>Imported Studio</title><link rel="stylesheet" href="./styles.css?v=1"><style>.inline { color: teal }</style><script type="application/ld+json">{"name":"Studio"}</script></head><body><h1 class="inline">An imported website</h1><script src="script.js"></script><script>window.inlineImport = true;</script></body></html>';
 await writeFile(path.join(profile,'index.html'),importHTML);
 await writeFile(path.join(profile,'styles.css'),'body { background: pink; }');
 await writeFile(path.join(profile,'script.js'),'window.externalImport = true;');
 async function importPaths(paths){
   const root=await send('DOM.getDocument');
   const input=await send('DOM.querySelector',{nodeId:root.root.nodeId,selector:'#import-files'});
   await send('DOM.setFileInputFiles',{nodeId:input.nodeId,files:paths.map(p=>path.join(profile,p))});
 }
 assert.equal(await evaluate(`!!document.querySelector('[data-action="import"]')`),true);
 await importPaths(['index.html','styles.css','script.js']);
 await until(`document.querySelector('#project-name').value === 'Imported Studio'`);
 await evaluate(`document.querySelector('[data-action="export"]').click();document.querySelector('[data-action="export-files"]').click()`);
 const imported=await evaluate('window.exportsCaptured');
 assert.match(imported['index.html'],/An imported website/);
 assert.match(imported['index.html'],/application\/ld\+json/);
 assert.match(imported['styles.css'],/background: pink/);assert.match(imported['styles.css'],/color: teal/);
 assert.match(imported['script.js'],/externalImport/);assert.match(imported['script.js'],/inlineImport/);
 assert.equal((imported['script.js'].match(/externalImport/g)||[]).length,1);
 await evaluate(`document.querySelector('[data-action="undo"]').click();document.querySelector('[data-action="export"]').click();document.querySelector('[data-action="export-files"]').click()`);
 assert.match((await evaluate('window.exportsCaptured'))['index.html'],/Browser-tested heading/);
 await importPaths(['styles.css']);
 await until(`JSON.parse(localStorage.getItem('umbra-project')).css === 'body { background: pink; }'`);
 await evaluate(`document.querySelector('[data-action="export"]').click();document.querySelector('[data-action="export-files"]').click()`);
 const cssOnly=await evaluate('window.exportsCaptured');assert.equal(cssOnly['styles.css'],'body { background: pink; }');assert.match(cssOnly['index.html'],/Browser-tested heading/);assert.match(cssOnly['script.js'],/dataset.tested/);
 await evaluate(`document.querySelector('[data-action="undo"]').click()`);
 await importPaths(['index.html']);
 await until(`document.querySelector('#modal').open`);
 assert.match(await evaluate(`document.querySelector('#modal').textContent`),/styles.css/);
 assert.match(await evaluate(`document.querySelector('#modal').textContent`),/script.js/);
 await evaluate(`document.querySelector('#modal').close();document.querySelector('[data-action="undo"]').click()`);
 await writeFile(path.join(profile,'second.html'),'<h1>Second page</h1>');
 await importPaths(['index.html','second.html']);
 await until(`document.querySelector('#toast').textContent === 'Import one HTML page at a time.'`);
 assert.equal(await evaluate(`document.querySelector('#project-name').value`),'Untitled website');
 await evaluate(`document.querySelector('[data-mode="design"]').click();document.querySelector('[data-device="phone"]').click()`);
 assert.equal(await evaluate(`document.querySelector('#canvas-frame').style.width`),'390px');
 await evaluate(`document.querySelector('[data-device="desktop"]').click()`);
 await new Promise(r=>setTimeout(r,300));const screenshot=await send('Page.captureScreenshot',{format:'png'});await writeFile('test-results/workspace.png',Buffer.from(screenshot.data,'base64'));
 console.log('PASS: insertion, inspector, source synchronization, undo/redo, pending JS export, clean three-file export, responsive canvas, linked and inline website import, CSS-only import, import undo, missing-file notice, multiple-page rejection.');
}finally{browser.kill();failPending(new Error('Browser closed'));await rm(profile,{recursive:true,force:true,maxRetries:3});}
