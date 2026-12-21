// Dependency-free Chromium smoke test. Run after npm run build.
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile, readFile } from 'node:fs/promises';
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
 // Import a real folder through Chromium's directory input; assets are bundled, not read by URL.
 const siteDir=path.join(profile,'folder-site');
 for(const dir of ['docs','images','css','fonts','node_modules/pkg','.git'])await mkdir(path.join(siteDir,dir),{recursive:true});
 const logo='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><path fill="#8b5cf6" d="M0 0h20v20H0z"/></svg>';
 await writeFile(path.join(siteDir,'index.html'),'<html class="dark"><head><title>Folder Home</title><link rel="stylesheet" href="css/site.css"></head><body class="imported-body"><h1>Folder site</h1><img id="logo" src="images/logo.svg" width="40"><svg id="inline-logo" xmlns="http://www.w3.org/2000/svg"><path class="inline-shape" d="M0 0h10v10H0z"/></svg><a href="docs/about.html">About</a></body></html>');
 await writeFile(path.join(siteDir,'docs/about.html'),'<head><title>Nested About</title><link rel="stylesheet" href="../css/site.css"><link rel="stylesheet" href="about.css"></head><body class="imported-body"><h1>Nested page</h1><img id="logo" src="../images/logo.svg" width="40"><a href="../index.html">Home</a></body>');
 await writeFile(path.join(siteDir,'docs/about.css'),'h1{color:rgb(1, 2, 3)}');
 await writeFile(path.join(siteDir,'css/site.css'),'@import "theme.css"; .imported-body{background-image:url(../images/logo.svg);background-size:40px 40px}');
 await writeFile(path.join(siteDir,'css/theme.css'),'.imported-body h1{font-family:sans-serif}');
 await writeFile(path.join(siteDir,'images/logo.svg'),logo);
 await writeFile(path.join(siteDir,'images/pixel.png'),Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aer8AAAAASUVORK5CYII=','base64'));
 await writeFile(path.join(siteDir,'fonts/demo.woff2'),Buffer.from([0,255,128,7]));
 await writeFile(path.join(siteDir,'node_modules/pkg/index.html'),'<h1>Ignore me</h1>');await writeFile(path.join(siteDir,'.git/config'),'ignore');await writeFile(path.join(siteDir,'.env'),'ignore');
 await evaluate(`window.umbra=undefined;document.querySelector('[data-action="import"]').click()`);
 assert.equal(await evaluate(`!!document.querySelector('[data-action="import-folder"]')`),true);
 const folderRoot=await send('DOM.getDocument'),folderInput=await send('DOM.querySelector',{nodeId:folderRoot.root.nodeId,selector:'#import-folder'});
 await send('DOM.setFileInputFiles',{nodeId:folderInput.nodeId,files:[siteDir]});
 await until(`document.querySelector('#project-name').value === 'folder-site'`);
 assert.equal(await evaluate(`JSON.parse(localStorage.getItem('umbra-project')).pages.length`),2);
 assert.equal(await evaluate(`JSON.parse(localStorage.getItem('umbra-project')).assets['images/logo.svg'].mime`),'image/svg+xml');
 await evaluate(`document.querySelector('[data-mode="design"]').click()`);
 assert.equal(await frameEvaluate(`document.querySelector('#logo').complete && document.querySelector('#logo').naturalWidth>0`),true);
 assert.equal(await frameEvaluate(`document.body.className`),'imported-body');
 assert.equal(await frameEvaluate(`document.documentElement.className`),'dark');
 assert.match(await frameEvaluate(`getComputedStyle(document.body).backgroundImage`),/data:image\/svg\+xml;base64,/);
 await frameEvaluate(`document.querySelector('.inline-shape').dispatchEvent(new MouseEvent('click',{bubbles:true}))`);
 await until(`document.querySelector('#selection-status').textContent.includes('path')`);
 assert.equal(await evaluate(`!!document.querySelector('[data-property="style:fill"]')`),true);
 await evaluate(`document.querySelector('[data-mode="preview"]').click()`);
 assert.equal(await frameEvaluate(`document.querySelector('#logo').naturalWidth>0`),true);
 await frameEvaluate(`document.querySelector('a').click()`);
 await until(`document.querySelector('#active-filename').textContent === 'docs/about.html'`);
 assert.equal(await frameEvaluate(`document.querySelector('#logo').naturalWidth>0`),true);
 assert.equal(await frameEvaluate(`getComputedStyle(document.querySelector('h1')).color`),'rgb(1, 2, 3)');
 await evaluate(`window.folderExports=null;window.umbra={exportFiles:async files=>{window.folderExports=files;return true;},saveFile:async(k,c)=>{window.folderSaved=c;return true;}};document.querySelector('[data-action="export"]').click();document.querySelector('[data-action="export-files"]').click()`);
 const folderExport=await evaluate('window.folderExports');
 assert.equal(Buffer.from(folderExport['images/logo.svg'].data,'base64').toString(),logo);
 assert.deepEqual([...Buffer.from(folderExport['fonts/demo.woff2'].data,'base64')],[0,255,128,7]);
 assert.match(folderExport['docs/about.html'],/href="\.\.\/styles.css"/);
 assert.equal(Buffer.from(folderExport['css/theme.css'].data,'base64').toString(),'.imported-body h1{font-family:sans-serif}');
 assert.ok(!Object.keys(folderExport).some(name=>/node_modules|\.env|\.git/.test(name)));
 await evaluate(`document.querySelector('[data-action="save"]').click()`);
 await writeFile(path.join(profile,'folder.umbra'),await evaluate('window.folderSaved'));
 await evaluate(`document.querySelector('[data-action="undo"]').click()`);
 await importPaths(['folder.umbra']);await until(`document.querySelector('#project-name').value === 'folder-site'`);
 assert.equal(await frameEvaluate(`document.querySelector('#logo').naturalWidth>0`),true);
 await evaluate(`document.querySelector('[data-mode="design"]').click();document.querySelector('[data-left="assets"]').click();document.querySelector('[data-asset="images/logo.svg"]').click()`);
 assert.match(await evaluate(`JSON.parse(localStorage.getItem('umbra-project')).pages.find(page=>page.id===JSON.parse(localStorage.getItem('umbra-project')).activePageId).html`),/src="\.\.\/images\/logo.svg"/);
 await writeFile(path.join(profile,'loose.svg'),logo);await importPaths(['loose.svg']);
 await until(`!!JSON.parse(localStorage.getItem('umbra-project')).assets['loose.svg']`);
 await evaluate(`document.querySelector('[data-left="pages"]').click();document.querySelector('[data-action="page-rename"]').click();document.querySelector('#page-filename-input').value='deep/guides/team.html';document.querySelector('#page-form').requestSubmit()`);
 await until(`document.querySelector('#active-filename').textContent === 'deep/guides/team.html'`);
 assert.equal(await frameEvaluate(`document.querySelector('#logo').naturalWidth>0`),true);
 await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:path.join(profile,'downloads')});
 await evaluate(`window.umbra=undefined;document.querySelector('[data-action="export"]').click();document.querySelector('[data-action="export-files"]').click()`);
 let archive;for(let i=0;i<50;i++){archive=await readFile(path.join(profile,'downloads/folder-site.zip')).catch(()=>null);if(archive)break;await new Promise(r=>setTimeout(r,100));}
 assert.ok(archive,'Browser downloaded one ZIP');assert.equal(archive.readUInt32LE(0),0x04034b50);assert.ok(archive.includes(Buffer.from('deep/guides/team.html')));assert.ok(archive.includes(Buffer.from('images/logo.svg')));assert.ok(archive.includes(Buffer.from(logo)));
 await evaluate(`document.querySelector('[data-mode="design"]').click();document.querySelector('[data-element="heading"]').click();document.querySelector('[data-motion-action="create"]').click()`);
 assert.equal(await evaluate(`document.querySelectorAll('.motion-stop').length`),2);
 await evaluate(`document.querySelector('[data-motion-action="add"]').click();const x=document.querySelector('[data-motion-key="x"][data-motion-frame="1"]');x.value='42';x.dispatchEvent(new Event('change',{bubbles:true}))`);
 const animated=await evaluate(`JSON.parse(localStorage.getItem('umbra-project'))`);
 const animatedPage=animated.pages.find(page=>page.id===animated.activePageId);
 assert.match(animatedPage.css,/@keyframes umbra-motion-/);
 assert.match(animatedPage.css,/translate\(42px,/);
 if(animated.files)assert.match(animated.files[animatedPage.filename],/data-umbra-motion/);
 await evaluate(`document.querySelector('[data-motion-action="delete"]').click()`);
 const removed=await evaluate(`JSON.parse(localStorage.getItem('umbra-project'))`);
 assert.ok(!removed.pages.find(page=>page.id===removed.activePageId).css.includes('@keyframes umbra-motion-'));
 await evaluate(`document.querySelector('[data-action="undo"]').click()`);
 assert.match((await evaluate(`JSON.parse(localStorage.getItem('umbra-project'))`)).pages.find(page=>page.id===animated.activePageId).css,/@keyframes umbra-motion-/);
 await evaluate(`document.querySelector('[data-element="rectangle"]').click()`);
 await until(`document.querySelector('[data-property="position-mode"]')?.value === 'free'`);
 assert.equal(await frameEvaluate(`document.querySelector('[aria-label="Rectangle"]')?.hasAttribute('data-umbra-selected')`),true);
 const movedRectangle=await frameEvaluate(`(()=>{const el=document.querySelector('[aria-label="Rectangle"]');el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,clientX:100,clientY:100}));document.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:140,clientY:120}));document.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,clientX:140,clientY:120}));return el.style.left+' '+el.style.top})()`);
 assert.equal(movedRectangle,'120px 100px');
 await until(`JSON.parse(localStorage.getItem('umbra-project')).pages.find(p=>p.id===JSON.parse(localStorage.getItem('umbra-project')).activePageId).html.includes('left: 120px')`);
 assert.match(await evaluate(`JSON.parse(localStorage.getItem('umbra-project')).pages.find(p=>p.id===JSON.parse(localStorage.getItem('umbra-project')).activePageId).html`),/aria-label="Rectangle"[^>]*left: 120px; top: 100px/);
 await evaluate(`document.querySelector('[data-element="heading"]').click();const mode=document.querySelector('[data-property="position-mode"]');mode.value='free';mode.dispatchEvent(new Event('change',{bubbles:true}))`);
 await until(`(()=>{const p=JSON.parse(localStorage.getItem('umbra-project'));const html=p.pages.find(page=>page.id===p.activePageId).html;return [...new DOMParser().parseFromString(html,'text/html').querySelectorAll('h2')].at(-1)?.style.position==='absolute'})()`);
 assert.equal(await frameEvaluate(`document.querySelector('[data-umbra-selected]')?.tagName`),'H2');
 const movedHeading=await frameEvaluate(`(()=>{const el=document.querySelector('[data-umbra-selected]');const before=[parseFloat(el.style.left),parseFloat(el.style.top)];el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,clientX:100,clientY:100}));document.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:125,clientY:115}));document.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,clientX:125,clientY:115}));return [parseFloat(el.style.left)-before[0],parseFloat(el.style.top)-before[1]]})()`);
 assert.deepEqual(movedHeading,[25,15]);
 await evaluate(`(()=>{const mode=document.querySelector('[data-property="position-mode"]');mode.value='flow';mode.dispatchEvent(new Event('change',{bubbles:true}))})()`);
 await until(`document.querySelector('[data-property="position-mode"]')?.value === 'flow'`);
 const directDrag=await frameEvaluate(`(()=>{const el=document.querySelector('[data-umbra-selected]');el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,button:0,clientX:100,clientY:100}));document.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:130,clientY:110}));document.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,clientX:130,clientY:110}));return [el.style.position,el.style.left,el.style.top]})()`);
 assert.equal(directDrag[0],'absolute');
 await until(`document.querySelector('[data-property="position-mode"]')?.value === 'free'`);


 await new Promise(r=>setTimeout(r,300));const screenshot=await send('Page.captureScreenshot',{format:'png'});await writeFile('test-results/workspace.png',Buffer.from(screenshot.data,'base64'));
 console.log('PASS: insertion, inspector, source synchronization, undo/redo, pending JS export, clean three-file export, responsive canvas, linked and inline website import, CSS-only import, import undo, missing-file notice, multipage import, page creation/switching, pending edits, local/shared sources, rename, homepage, duplication, deletion, undo, save, site export and real sandboxed page-link navigation, real directory selection, nested assets, SVG rendering/editing, CSS imports, metadata, binary export and folder-project reopening, asset-library SVG insertion, loose SVG import, cross-directory page rename an actual browser ZIP download, visual keyframe editing with undo, freeform shape dragging, and direct dragging of an existing element.');
}finally{browser.kill();failPending(new Error('Browser closed'));await rm(profile,{recursive:true,force:true,maxRetries:3});}
