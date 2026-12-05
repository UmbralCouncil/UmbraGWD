import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,mkdir,writeFile,readFile,symlink,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { readFolder,prepareExport,ensureExportPath } from '../electron/folder.cjs';
import { safePath,resolvePath,relativePath,checkPathConflicts } from '../src/paths.ts';
import { embedCSS,rebaseCSS } from '../src/assets.ts';
import { starter,createPage,parseProject,exportFiles } from '../src/document.ts';
import { createZip,crc32 } from '../src/zip.ts';
const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path fill="purple" d="M0 0h10v10H0z"/></svg>';

test('folder scan reads nested SVG/binary assets and skips dependencies, hidden files and symlinks',async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'umbra-folder-'));
  try{
    for(const dir of ['docs','images','node_modules','node_modules/pkg','.git'])await mkdir(path.join(root,dir),{recursive:true});
    await writeFile(path.join(root,'index.html'),'<img src="images/logo.svg">');await writeFile(path.join(root,'docs/about.html'),'<h1>About</h1>');await writeFile(path.join(root,'images/logo.svg'),svg);await writeFile(path.join(root,'images/pixel.png'),Buffer.from([0,255,128,1]));await writeFile(path.join(root,'node_modules/pkg/index.html'),'dependency');await writeFile(path.join(root,'.env'),'secret');await writeFile(path.join(root,'.git/config'),'ignored');await writeFile(path.join(root,'server.py'),'unsupported');await symlink('/etc/passwd',path.join(root,'linked.txt'));
    const result=await readFolder(root);assert.deepEqual(result.files.map(f=>f.name).sort(),['docs/about.html','images/logo.svg','images/pixel.png','index.html']);
    const logo=result.files.find(f=>f.name==='images/logo.svg');assert.equal(logo.mime,'image/svg+xml');assert.equal(Buffer.from(logo.data,'base64').toString(),svg);assert.ok(result.skipped>=4);
  }finally{await rm(root,{recursive:true,force:true});}
});
test('paths resolve nested and root references without allowing traversal or Windows device names',()=>{
  for(const name of ['/root.svg','../root.svg','a/../b.svg','a\\b.svg','CON.svg','a//b.svg'])assert.equal(safePath(name),false);
  assert.equal(safePath('images/brand logo.svg'),true);assert.deepEqual(resolvePath('../images/brand%20logo.svg?v=1#mark','docs/about.html'),{path:'images/brand logo.svg',suffix:'?v=1#mark'});assert.equal(relativePath('docs/about.html','images/logo.svg'),'../images/logo.svg');assert.throws(()=>checkPathConflicts(['assets','assets/logo.svg']));
});
test('SVG and binary bytes round-trip with nested exports and generated names avoid original asset collisions',()=>{
  const p=structuredClone(starter);p.assets={'images/logo.svg':{mime:'image/svg+xml',data:Buffer.from(svg).toString('base64')},'styles.css':{mime:'text/css',data:Buffer.from('original CSS').toString('base64')}};const page=createPage('docs/about.html','About','<img src="../images/logo.svg">');page.css='img{width:40px}';p.pages.push(page);
  const parsed=parseProject(JSON.stringify(p));assert.deepEqual(parsed.assets,p.assets);const files=exportFiles(parsed);assert.match(files['docs/about.html'],/href="\.\.\/umbra-shared-1.css"/);assert.match(files['docs/about.html'],/href="about.html.css"/);assert.equal(Buffer.from(files['images/logo.svg'].data,'base64').toString(),svg);assert.equal(Buffer.from(files['styles.css'].data,'base64').toString(),'original CSS');assert.ok(files['umbra-shared-1.css']);
});
test('CSS asset URLs resolve against original stylesheet paths and SVG is embedded with correct MIME',()=>{
  const css='@import "./theme.css"; .logo{background:url(../images/logo.svg#mark)}';assert.equal(rebaseCSS(css,'css/site.css','docs/about.html'),'@import "../css/theme.css"; .logo{background:url("../images/logo.svg#mark")}');
  const embedded=embedCSS('body{background:url(../images/logo.svg)}','css/site.css',{'images/logo.svg':{mime:'image/svg+xml',data:Buffer.from(svg).toString('base64')}});assert.match(embedded,/data:image\/svg\+xml;base64,/);
});
test('native export preserves binary SVG bytes and refuses symlink destinations',async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'umbra-export-'));
  try{
    const files={'index.html':'<h1>Home</h1>','docs/about.html':'<h1>About</h1>','images/logo.svg':{encoding:'base64',data:Buffer.from(svg).toString('base64')},'styles.css':'','script.js':''};
    for(const {name,data}of prepareExport(files)){const target=await ensureExportPath(root,name,true);await writeFile(target,data);}
    assert.equal(await readFile(path.join(root,'images/logo.svg'),'utf8'),svg);assert.equal(await readFile(path.join(root,'docs/about.html'),'utf8'),'<h1>About</h1>');
    await symlink('/tmp',path.join(root,'linked'));await assert.rejects(()=>ensureExportPath(root,'linked/escape.svg',true));
    assert.throws(()=>prepareExport({...files,'../outside.svg':'bad'}));assert.throws(()=>prepareExport({...files,'images/LOGO.svg':'bad'}));assert.throws(()=>prepareExport({...files,'images':'bad'}));
  }finally{await rm(root,{recursive:true,force:true});}
});
test('ZIP export keeps nested paths, UTF-8 filenames and asset data intact',()=>{
  assert.equal(crc32(new TextEncoder().encode('123456789')),0xcbf43926);
  const data=Buffer.from([0,255,2,3]),zip=createZip({'docs/about.html':'<h1>About</h1>','images/logo.svg':{encoding:'base64',data:Buffer.from(svg).toString('base64')},'images/é.png':{encoding:'base64',data:data.toString('base64')}});
  const entries=new Map();let at=0;const view=new DataView(zip.buffer);
  while(view.getUint32(at,true)===0x04034b50){const length=view.getUint32(at+18,true),n=view.getUint16(at+26,true),extra=view.getUint16(at+28,true),name=new TextDecoder().decode(zip.slice(at+30,at+30+n)),start=at+30+n+extra;entries.set(name,zip.slice(start,start+length));at=start+length;}
  assert.equal(new TextDecoder().decode(entries.get('images/logo.svg')),svg);assert.deepEqual(Buffer.from(entries.get('images/é.png')),data);assert.equal(view.getUint32(zip.length-22,true),0x06054b50);assert.equal(view.getUint16(zip.length-14,true),3);
});

test('asset-only folders add SVGs to the existing site without replacing pages or sources',async()=>{
  const {importFolder}=await import('../src/import.ts');
  const result=importFolder([{name:'icons/mark.svg',mime:'image/svg+xml',data:Buffer.from(svg).toString('base64')}],starter,'icons');
  assert.deepEqual(result.project.pages,starter.pages);assert.equal(result.project.css,starter.css);assert.equal(result.project.name,starter.name);assert.equal(result.project.assets['icons/mark.svg'].mime,'image/svg+xml');
});
