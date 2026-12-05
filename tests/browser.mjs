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
 await until('window.exportsCaptured !== null');const files=await evaluate('window.exportsCaptured');assert.equal(files['index.html.js'],'document.body.dataset.tested = "yes";');assert.match(files['index.html'],/Browser-tested heading/);assert.ok(!files['index.html'].includes('data-ugid'));assert.ok(files['styles.css'].length>100);
 await evaluate(`document.querySelector('[data-language="html"]').click();const homeSource=document.querySelector('#source');homeSource.value += '<a href="about.html#intro">About the studio</a>';homeSource.dispatchEvent(new Event('input'))`);
 // Page creation, pending-source preservation, scopes, rename, homepage and undo.
 await evaluate(`document.querySelector('[data-left="pages"]').click();document.querySelector('[data-action="page-add"]').click();document.querySelector('#page-title-input').value='About';document.querySelector('#page-filename-input').value='about.html';document.querySelector('#page-form').requestSubmit()`);
 await until(`document.querySelector('#active-filename').textContent === 'about.html'`);
 await evaluate(`document.querySelector('[data-language="html"]').click();const area=document.querySelector('#source');area.value='<h1 id="intro">About this studio</h1><a href="index.html">Back home</a>';area.dispatchEvent(new Event('input'));document.querySelector('[data-page]').click()`);
 assert.equal(await evaluate(`document.querySelector('#active-filename').textContent`),'index.html');
 assert.match(await evaluate(`document.querySelector('#source').value`),/Browser-tested heading/);
 await evaluate(`document.querySelectorAll('[data-page]')[1].click()`);
 assert.match(await evaluate(`document.querySelector('#source').value`),/About this studio/);
 await evaluate(`document.querySelector('[data-language="css"]').click();const c=document.querySelector('#source');c.value='h1 { color: plum; }';c.dispatchEvent(new Event('input'));const scope=document.querySelector('#source-scope');scope.value='shared';scope.dispatchEvent(new Event('change'));c.value='body { font-family: sans-serif; }';c.dispatchEvent(new Event('input'));document.querySelector('[data-language="js"]').click();document.querySelector('#source').value='window.sharedScript = true;';document.querySelector('#source').dispatchEvent(new Event('input'));scope.value='page';scope.dispatchEvent(new Event('change'));document.querySelector('#source').value='window.aboutScript = true;';document.querySelector('#source').dispatchEvent(new Event('input'))`);
 await evaluate(`document.querySelector('[data-action="page-rename"]').click();document.querySelector('#page-filename-input').value='studio.html';document.querySelector('#page-form').requestSubmit()`);
 await until(`document.querySelector('#active-filename').textContent === 'studio.html'`);
 await evaluate(`document.querySelector('[data-action="page-home"]').click()`);
 assert.equal(await evaluate(`document.querySelector('#active-filename').textContent`),'index.html');
 await evaluate(`document.querySelector('[data-action="undo"]').click()`);
 assert.equal(await evaluate(`document.querySelector('#active-filename').textContent`),'studio.html');
 await evaluate(`document.querySelector('[data-action="save"]').click()`);
 const saved=JSON.parse(await evaluate('window.savedProject'));assert.equal(saved.version,2);assert.equal(saved.pages.length,2);assert.equal(saved.pages[1].filename,'studio.html');assert.match(saved.pages[1].css,/plum/);assert.equal(saved.js,'window.sharedScript = true;');assert.equal(saved.pages[1].js,'window.aboutScript = true;');assert.match(saved.pages[1].html,/href="index.html"/);assert.match(saved.pages[0].html,/studio.html#intro/);
 await evaluate(`document.querySelector('[data-action="export"]').click();document.querySelector('[data-action="export-files"]').click()`);
 const site=await evaluate('window.exportsCaptured');assert.match(site['studio.html'],/studio.html.css/);assert.equal(site['studio.html.css'],'h1 { color: plum; }');assert.equal(site['studio.html.js'],'window.aboutScript = true;');assert.ok(!site['index.html'].includes('studio.html.js'));assert.equal(site['script.js'],'window.sharedScript = true;');
 // Follow an authored page link inside the real sandboxed preview frame.
 async function frameEvaluate(expression){
   await new Promise(r=>setTimeout(r,200));
   const targets=await send('Target.getTargets');
   const child=targets.targetInfos.find(t=>t.type==='iframe');
   let contextId, childSession=sessionId;
   if(child){childSession=(await send('Target.attachToTarget',{targetId:child.targetId,flatten:true})).sessionId;}
   else {const tree=await send('Page.getFrameTree');const frame=tree.frameTree.childFrames?.[0]?.frame;assert.ok(frame,JSON.stringify(targets));contextId=(await send('Page.createIsolatedWorld',{frameId:frame.id,worldName:'umbra-test'})).executionContextId;}
   const result=await send('Runtime.evaluate',{expression,...(contextId?{contextId}:{}),returnByValue:true},childSession);
   if(child)await send('Target.detachFromTarget',{sessionId:childSession}).catch(()=>{});
   if(result.exceptionDetails)throw new Error(JSON.stringify(result.exceptionDetails));return result.result.value;
 }

 await evaluate(`document.querySelector('[data-page]').click();document.querySelector('[data-mode="preview"]').click()`);
 assert.equal(await frameEvaluate(`document.title`),'Untitled website');
 await frameEvaluate(`document.querySelector('a[href="studio.html#intro"]').click()`);
 await until(`document.querySelector('#active-filename').textContent === 'studio.html'`);
 assert.equal(await frameEvaluate(`document.querySelector('h1').textContent`),'About this studio');
 await frameEvaluate(`document.querySelector('a[href="index.html"]').click()`);
 await until(`document.querySelector('#active-filename').textContent === 'index.html'`);
 await evaluate(`document.querySelectorAll('[data-page]')[1].click();document.querySelector('[data-mode="code"]').click()`);
 // Duplicate and delete are reversible and cannot delete the last page.
 await evaluate(`document.querySelector('[data-action="page-duplicate"]').click();document.querySelector('#page-filename-input').value='copy.html';document.querySelector('#page-form').requestSubmit()`);
 assert.equal(await evaluate(`JSON.parse(localStorage.getItem('umbra-project')).pages.length`),3);
 await evaluate(`document.querySelector('[data-action="page-delete"]').click();document.querySelector('#modal [value="delete"]').click()`);
 await until(`JSON.parse(localStorage.getItem('umbra-project')).pages.length === 2`);
 await evaluate(`document.querySelector('[data-action="undo"]').click()`);
 assert.equal(await evaluate(`JSON.parse(localStorage.getItem('umbra-project')).pages.length`),3);
 // Saved version-2 projects reopen with active page and both source scopes intact.
 await writeFile(path.join(profile,'multipage.umbra'),JSON.stringify(saved));
 const v2Root=await send('DOM.getDocument');const v2Input=await send('DOM.querySelector',{nodeId:v2Root.root.nodeId,selector:'#import-files'});
 await send('DOM.setFileInputFiles',{nodeId:v2Input.nodeId,files:[path.join(profile,'multipage.umbra')]});
 await until(`JSON.parse(localStorage.getItem('umbra-project')).pages.length === 2`);
 assert.equal(await evaluate(`document.querySelector('#active-filename').textContent`),'studio.html');
 assert.equal(await evaluate(`JSON.parse(localStorage.getItem('umbra-project')).js`),'window.sharedScript = true;');
 // Restore the original single-page fixture before import coverage.
 await writeFile(path.join(profile,'original.umbra'),JSON.stringify({version:1,name:'Untitled website',html:'<h1>Browser-tested heading</h1>',css:'body { color: black; }',js:'document.body.dataset.tested = "yes";'}));
 const originalRoot=await send('DOM.getDocument');const originalInput=await send('DOM.querySelector',{nodeId:originalRoot.root.nodeId,selector:'#import-files'});
 await send('DOM.setFileInputFiles',{nodeId:originalInput.nodeId,files:[path.join(profile,'original.umbra')]});
 await until(`JSON.parse(localStorage.getItem('umbra-project')).pages.length === 1`);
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
 assert.match(imported['index.html.css'],/background: pink/);assert.match(imported['index.html.css'],/color: teal/);
 assert.match(imported['index.html.js'],/externalImport/);assert.match(imported['index.html.js'],/inlineImport/);
 assert.equal((imported['index.html.js'].match(/externalImport/g)||[]).length,1);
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
 await writeFile(path.join(profile,'second.html'),'<head><title>Second</title><link rel="stylesheet" href="styles.css"></head><body><h1>Second page</h1><script src="script.js"></script></body>');
 await importPaths(['index.html','second.html','styles.css','script.js']);
 await until(`JSON.parse(localStorage.getItem('umbra-project')).pages.length === 2`);
 assert.equal(await evaluate(`document.querySelector('#project-name').value`),'Imported Studio');
 await evaluate(`document.querySelector('[data-action="export"]').click();document.querySelector('[data-action="export-files"]').click()`);
 const multiImport=await evaluate('window.exportsCaptured');assert.equal(multiImport['styles.css'],'body { background: pink; }');assert.equal(multiImport['script.js'],'window.externalImport = true;');assert.match(multiImport['index.html.css'],/color: teal/);assert.ok(!multiImport['index.html.css'].includes('background: pink'));assert.match(multiImport['second.html'],/Second page/);assert.ok(!multiImport['second.html.js']);
 await evaluate(`document.querySelector('[data-action="undo"]').click()`);


 await evaluate(`document.querySelector('[data-mode="design"]').click();document.querySelector('[data-device="phone"]').click()`);
 assert.equal(await evaluate(`document.querySelector('#canvas-frame').style.width`),'390px');
 await evaluate(`document.querySelector('[data-device="desktop"]').click()`);
 await new Promise(r=>setTimeout(r,300));const screenshot=await send('Page.captureScreenshot',{format:'png'});await writeFile('test-results/workspace.png',Buffer.from(screenshot.data,'base64'));
 console.log('PASS: insertion, inspector, source synchronization, undo/redo, pending JS export, clean three-file export, responsive canvas, linked and inline website import, CSS-only import, import undo, missing-file notice, multipage import, page creation/switching, pending edits, local/shared sources, rename, homepage, duplication, deletion, undo, save, site export and real sandboxed page-link navigation.');
}finally{browser.kill();failPending(new Error('Browser closed'));await rm(profile,{recursive:true,force:true,maxRetries:3});}
