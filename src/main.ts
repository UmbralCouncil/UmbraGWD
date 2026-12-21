import './style.css';
import { workspaceProject, workspaceFiles, currentFile, refreshPage, syncWorkspacePages } from './workspace';
import { importWebsite, importFolder } from './import';
import { starter, parseProject, escapeHTML as esc, exportFiles, standalone, currentPage, createPage, nextFilename, validateFilename, pageAsset, sharedAsset, attributes, type WebsiteFiles, type Project } from './document';
import { embedCSS, embedHTML, rebaseCSS, encodeBytes, dataURL, mimeFor, ignoredDirectory, MAX_FOLDER_BYTES, type FolderFile } from './assets';
import { safePath, resolvePath, relativePath } from './paths';
import { createZip } from './zip';
import { icon } from './icons';
import { initialMotion, readMotion, writeMotion, animationValue, type Motion, type MotionFrame } from './motion';
interface WorkspaceInput {name:string;root:string;id:string;files:FolderFile[];skipped:number}
let workspace: {root:string;id:string;originals:WebsiteFiles}|null=null;
let renderEpoch=0;
declare global { interface Window { umbra?: { openWorkspace(): Promise<WorkspaceInput|null>; reloadWorkspace(id:string): Promise<WorkspaceInput>; saveWorkspace(files:WebsiteFiles,id:string): Promise<{saved:number;deleted:number}>; preview(files:WebsiteFiles,id?:string): Promise<string>; onPreviewNavigation(callback:(value:{path:string;hash:string})=>void):void; windowAction(action: string): Promise<void>; openProject(): Promise<string|null>; saveFile(kind: string, content: string): Promise<boolean>; importFolder(): Promise<{name:string;files:FolderFile[];skipped:number}|null>; exportFiles(files: WebsiteFiles): Promise<boolean> } } }
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!;
let project: Project = structuredClone(starter);
try { const saved = localStorage.getItem('umbra-project'); if(saved) project = parseProject(saved); } catch { /* Start fresh when recovery is unavailable. */ }
let selected = '', mode: 'design'|'code'|'preview' = 'design', language: 'html'|'css'|'js' = 'html', device = 'desktop', leftTab = 'elements';
let previewHash = '';
let sourceScope: 'page'|'shared' = 'page';
const active = () => currentPage(project);
const sourceValue = () => project.files ? project.files[currentFile(project)]||'' : language === 'html' ? active().html : (sourceScope === 'page' ? active() : project)[language];
let past: string[] = [], future: string[] = [], dirty = false, codeTimer: ReturnType<typeof setTimeout> | undefined;
let idCounter = 0, session = crypto.randomUUID();
let pendingPosition: {id:string;request:()=>void}|null = null;
const library = [
 {type:'section',name:'Section',icon:'box',desc:'A place to build'}, {type:'container',name:'Container',icon:'grid',desc:'Group your elements'},
 {type:'heading',name:'Heading',icon:'heading',desc:'Make a statement'}, {type:'text',name:'Paragraph',icon:'text',desc:'Tell your story'},
 {type:'button',name:'Button',icon:'button',desc:'A call to action'}, {type:'image',name:'Image',icon:'image',desc:'Bring it to life'},
 {type:'link',name:'Link',icon:'link',desc:'Connect the dots'}, {type:'divider',name:'Divider',icon:'minus',desc:'Give it some space'},
 {type:'rectangle',name:'Rectangle',icon:'box',desc:'Freeform shape'}, {type:'ellipse',name:'Ellipse',icon:'box',desc:'Freeform shape'}, {type:'diamond',name:'Diamond',icon:'box',desc:'Freeform shape'}
];
const btn = (action:string, ico:string, label:string, cls='') => `<button class="${cls}" data-action="${action}" title="${label}" aria-label="${label}">${icon(ico)}</button>`;
$('#app').innerHTML = `
<header class="titlebar"><div class="title-brand"><img class="umbra-mark" src="./logo.svg" alt="Umbra GWD"><b>UMBRA</b><span class="title-separator">/</span><span>GRAPHICAL WEB DESIGNER</span></div><span class="title-center">A little structure. Unlimited possibility.</span><div class="window-controls">${btn('minimize','minus','Minimize')}${btn('maximize','expand','Maximize or restore')}${btn('close','close','Close','close-window')}</div></header>
<header class="toolbar"><div class="project-control"><span class="project-icon">${icon('folder',20)}</span><div><input id="project-name" aria-label="Project name" value="${esc(project.name)}" maxlength="100"><span class="project-subtitle"><span class="save-dot"></span><span id="save-state">Recovered locally</span></span></div>${btn('project-menu','down','Project menu')}</div><div class="mode-switch"><button data-mode="design" class="active">${icon('cursor')}Design</button><button data-mode="code">${icon('code')}Code</button><button data-mode="preview">${icon('eye')}Preview</button></div><div class="toolbar-actions">${btn('undo','undo','Undo (Ctrl+Z)')}${btn('redo','redo','Redo (Ctrl+Shift+Z)')}<span class="vertical-rule"></span><button data-action="import" class="import-button" title="Import HTML, CSS, JavaScript or an Umbra project">${icon('folder')}<span>Import</span>${icon('down',12)}</button><button data-action="save" class="save-button">${icon('save')}<span id="save-button-label">Save project</span></button><button data-action="export" class="primary">${icon('download')}Export ${icon('down',12)}</button></div></header>
<div class="workspace"><aside class="rail"><button id="files-rail" data-left="files" title="Workspace files" hidden>${icon('folder',21)}</button><button data-left="elements" class="active" title="Add elements">${icon('plus',21)}</button><button data-left="pages" title="Pages">${icon('file',21)}</button><button data-left="assets" title="Assets">${icon('image',21)}</button><button data-left="layers" title="Layers">${icon('layers',21)}</button><div class="rail-bottom">${btn('help','help','Keyboard shortcuts')}</div></aside>
<aside class="left-panel"><div class="panel-tabs"><button id="files-tab" data-left="files" hidden>Files</button><button data-left="pages">Pages <span id="page-count"></span></button><button data-left="elements" class="active">Elements</button><button data-left="layers">Layers <span id="layer-count">0</span></button><button data-left="assets">Assets <span id="asset-count">0</span></button></div><div id="files-panel" hidden></div><div id="pages-panel" hidden></div><div id="assets-panel" hidden></div><div id="elements-panel"><div class="search-field">${icon('search',15)}<input id="element-search" placeholder="Find an element…" aria-label="Find an element"><kbd>/</kbd></div><div class="section-label">BUILDING BLOCKS <span>11</span></div><div class="element-grid">${library.map(e=>`<button class="element-card" draggable="true" data-element="${e.type}" title="Drag onto the canvas or click to add"><span>${icon(e.icon,23)}</span><strong>${e.name}</strong></button>`).join('')}</div><div class="drag-hint">${icon('move',15)}<span>Drag an element onto your canvas.<br>Big ideas start with small blocks.</span></div><div class="starter-card"><span class="starter-symbol">✳</span><span class="section-label">YOUR NEXT GREAT IDEA</span><h3>A blank canvas.<br>Endless possibilities.</h3><p>Start fresh and make it yours.</p><button data-action="new">Create a new project ${icon('arrow',14)}</button></div></div><div id="layers-panel" hidden><div class="layer-intro">Your page, one layer at a time.</div><div id="layer-tree"></div><p class="layer-note">Drag layers to reorder. Drop into containers to nest.</p></div><div class="left-footer"><span class="live-indicator"></span> LOCAL WORKSPACE <span>v0.4</span></div></aside>
<main class="editor-area"><div id="workspace-bar" hidden><span id="workspace-path"></span><button data-action="reload-workspace">${icon('redo',13)}Reload folder</button></div><div class="canvas-toolbar"><div class="canvas-breadcrumb">${icon('file',14)}<span id="active-filename">index.html</span><span class="breadcrumb-slash">/</span><span id="view-label">Design canvas</span></div><div class="device-switch">${['desktop','tablet','phone'].map(d=>`<button data-device="${d}" class="${d==='desktop'?'active':''}" title="${d}" aria-label="${d} viewport">${icon(d,16)}</button>`).join('')}</div><div class="canvas-size"><span id="viewport-size">Auto</span><span class="vertical-rule"></span><button data-action="fit" title="Reset desktop viewport">Fit ${icon('down',12)}</button></div></div><div class="canvas-stage" id="canvas-stage"><div class="canvas-caption"><span id="canvas-caption">DESKTOP</span><span><span class="live-indicator"></span> <span id="canvas-state">LIVE CANVAS</span></span></div><div class="canvas-frame" id="canvas-frame"><iframe id="canvas" title="Website canvas" sandbox="allow-scripts"></iframe></div><div class="canvas-bottom"><span id="canvas-help">Click to select · Double-click text to edit</span><span>CRAFTED IN UMBRA <span class="violet">◈</span></span></div></div><div class="code-area" id="code-area" hidden><div class="code-tabs"><select id="workspace-file-select" aria-label="Workspace file" hidden></select><button data-language="html" class="active"><span class="file-dot html-dot"></span><span id="html-tab-name">index.html</span></button><button data-language="css"><span class="file-dot css-dot"></span><span id="css-tab-name">Page CSS</span></button><button data-language="js"><span class="file-dot js-dot"></span><span id="js-tab-name">Page JS</span></button><select id="source-scope" aria-label="Source scope"><option value="page">This page</option><option value="shared">Shared across pages</option></select></div><div id="file-asset-preview" hidden></div><div class="code-editor"><pre id="line-numbers" aria-hidden="true"></pre><textarea id="source" spellcheck="false" aria-label="HTML source code" autocapitalize="off"></textarea></div><div class="code-footer"><span id="cursor-position">Ln 1, Col 1</span><span>UTF-8 <span id="language-label">HTML</span></span></div></div></main>
<aside class="inspector"><header><span>Properties</span>${icon('settings',15)}</header><div id="inspector-content"></div><div class="inspector-footer">${icon('code',14)}<span>Your vision. Your code.</span></div></aside></div>
<footer class="statusbar"><span><span class="live-indicator"></span><span id="status-message">All systems creative.</span></span><span id="selection-status">No element selected</span><span>HTML · CSS · JS<span class="status-brand">UMBRA GWD</span></span></footer>
<div id="popover" class="popover" hidden></div><div id="toast" role="status" hidden></div><input type="file" id="open-file" accept=".umbra,application/json" hidden><input type="file" id="import-files" accept=".html,.htm,.css,.js,.mjs,.umbra,.svg,.png,.jpg,.jpeg,.gif,.webp,.avif,.ico,.woff,.woff2,.ttf,.otf,.mp3,.wav,.ogg,.mp4,.webm,.pdf,.json,.txt,.xml" multiple hidden><input type="file" id="import-folder" webkitdirectory directory multiple hidden><dialog id="modal"></dialog>`;

function workspaceChanges(files=workspaceFiles(project)) {
  if(!workspace)return {changed:0,deleted:0};
  const same=(a:WebsiteFiles[string]|undefined,b:WebsiteFiles[string]|undefined)=>{if(a===undefined||b===undefined)return a===b;const encoded=(value:WebsiteFiles[string])=>typeof value==='string'?encodeBytes(new TextEncoder().encode(value)):value.data;return encoded(a)===encoded(b);};
  return {changed:Object.keys(files).filter(name=>!same(files[name],workspace!.originals[name])).length,deleted:Object.keys(workspace.originals).filter(name=>!Object.hasOwn(files,name)).length};
}
function renderFileExplorer(){
  const enabled=!!project.files;
  $('#files-tab').hidden=!enabled;$('#files-rail').hidden=!enabled;$('#workspace-bar').hidden=!enabled;
  $('#workspace-path').textContent=workspace?workspace.root:'Recovered workspace snapshot — open the folder to reconnect';
  $<HTMLButtonElement>('[data-action="reload-workspace"]').disabled=!workspace;
  $('#save-button-label').textContent=workspace?'Save files':'Save project';
  $('#workspace-file-select').hidden=!enabled;
  document.querySelectorAll<HTMLElement>('.code-tabs [data-language],#source-scope').forEach(el=>el.hidden=enabled);
  if(!enabled)return;
  const names=Object.keys(workspaceFiles(project)).sort();
  $('#workspace-file-select').innerHTML=names.map(name=>`<option value="${esc(name)}" ${name===currentFile(project)?'selected':''}>${esc(name)}</option>`).join('');
  const tree:{[key:string]:any}={};for(const name of names){const parts=name.split('/');let node=tree;for(const part of parts.slice(0,-1))node=node[part]??={};node[parts.at(-1)!]=name;}
  const render=(node:typeof tree):string=>Object.entries(node).map(([name,value])=>typeof value==='string'?`<button class="file-row ${currentFile(project)===value?'active':''}" data-workspace-file="${esc(value)}">${icon(/\.html?$/i.test(value)?'file':/\.(?:css|m?js)$/i.test(value)?'code':'image',13)}<span>${esc(name)}</span></button>`:`<details open><summary>${icon('folder',13)}${esc(name)}</summary>${render(value)}</details>`).join('');
  $('#files-panel').innerHTML=`<div class="layer-intro">${workspace?'Editing files in the selected folder. Save writes directly to disk.':'Workspace file snapshot; open a folder for disk-backed editing.'}</div><div class="file-tree">${render(tree)}</div>`;
}
function openWorkspaceFile(name:string){
  flushCode();project.activeFile=name;
  const page=project.pages.find(page=>page.filename===name);if(page){project.activePageId=page.id;selected='';normalize();}
  setMode('code');renderFileExplorer();renderCode();
}
async function loadWorkspace(input: WorkspaceInput){
  flushCode();const next=workspaceProject(input);
  project=parseProject(JSON.stringify(next));workspace={root:input.root,id:input.id,originals:structuredClone(workspaceFiles(project))};
  past=[];future=[];selected='';normalize();leftTab='files';
  document.querySelectorAll<HTMLElement>('[data-left]').forEach(el=>el.classList.toggle('active',el.dataset.left==='files'));
  for(const name of ['elements','layers','pages','assets','files'])$(`#${name}-panel`).hidden=name!=='files';
  update();toast(`Opened workspace: ${input.root}`);
}
async function saveWorkspace(){
  flushCode();syncWorkspacePages(project);const snapshot=structuredClone(workspaceFiles(project));
  if(!workspace||!window.umbra?.saveWorkspace)throw new Error('Open the folder in Electron to save workspace files.');
  const id=workspace.id,result=await window.umbra.saveWorkspace(snapshot,id);
  if(workspace?.id!==id)return;
  workspace.originals=snapshot;dirty=workspaceChanges().changed+workspaceChanges().deleted>0;
  $('#save-state').textContent=dirty?'New unsaved changes':'Saved to workspace folder';
  toast(`Saved ${result.saved} files${result.deleted?`, removed ${result.deleted} files`:''}.`);
}
async function reloadWorkspace(){
  if(!workspace||!window.umbra?.reloadWorkspace)return;
  const m=$<HTMLDialogElement>('#modal');m.onclose=null;m.returnValue='';
  m.innerHTML='<form method="dialog"><h2>Reload folder from disk?</h2><p>This replaces editor changes with the current files on disk.</p><div class="modal-actions"><button value="cancel">Keep editing</button><button class="primary" value="reload">Reload folder</button></div></form>';
  m.onclose=()=>{if(m.returnValue==='reload'&&workspace)void window.umbra!.reloadWorkspace(workspace.id).then(loadWorkspace).catch(error=>toast(error.message));};m.showModal();
}

function updateSourceLabels() {
  $('#active-filename').textContent=active().filename;
  $('#html-tab-name').textContent=active().filename;
  $('#css-tab-name').textContent=sourceScope==='shared'?sharedAsset(project,'css'):pageAsset(active(),'css',project);
  $('#js-tab-name').textContent=sourceScope==='shared'?sharedAsset(project,'js'):pageAsset(active(),'js',project);
  $<HTMLSelectElement>('#source-scope').value=sourceScope;
  $<HTMLSelectElement>('#source-scope').disabled=language==='html';
}
function renderAssets() {
  const assets=Object.entries(project.assets||{});$('#asset-count').textContent=String(assets.length);
  $('#assets-panel').innerHTML=`<div class="layer-intro">Images, SVGs, fonts and static files.<br>Click or drag an image onto the canvas.</div>${assets.length?assets.map(([name,asset])=>`<button class="asset-row" data-asset="${esc(name)}" ${asset.mime.startsWith('image/')?'draggable="true"':''} title="${esc(name)}">${asset.mime.startsWith('image/')?`<img src="${dataURL(asset)}" alt="" loading="lazy">`:icon('file',20)}<span><strong>${esc(name.split('/').at(-1)!)}</strong><small>${esc(name)}</small></span></button>`).join(''):'<p class="empty-layers">Import a folder or image files to fill your asset library.</p>'}`;
}
function insertAsset(name:string,targetId=selected) {
  const asset=project.assets?.[name];if(!asset)return;
  if(!asset.mime.startsWith('image/')){toast(`Use this asset path in Code: ${relativePath(active().filename,name)}`);return;}
  mutate(d=>{const image=d.createElement('img');image.src=relativePath(active().filename,name);image.alt=name.split('/').at(-1)!.replace(/\.[^.]+$/,'').replace(/[-_]/g,' ');image.style.cssText='display:block;width:100%;max-width:480px;height:auto';image.dataset.ugid=`u${Date.now().toString(36)}${idCounter++}`;const target=d.querySelector(`[data-ugid="${targetId}"]`);if(target&&isContainer(target))target.append(image);else if(target)target.after(image);else d.body.append(image);selected=image.dataset.ugid;});
}
function renderPages() {
  renderFileExplorer();renderAssets();updateSourceLabels();$('#page-count').textContent=String(project.pages.length);
  $('#pages-panel').innerHTML=`<div class="pages-heading"><div><strong>Your website</strong><small>${project.pages.length} / 100 pages</small></div>${btn('page-add','plus','Add page')}</div><div class="page-list">${project.pages.map(page=>`<button data-page="${esc(page.id)}" class="page-row ${page.id===project.activePageId?'active':''}">${icon('file',16)}<span><strong>${esc(page.title||'Untitled page')}</strong><small>${esc(page.filename)}</small></span>${page.filename==='index.html'?'<span class="home-badge">HOME</span>':''}</button>`).join('')}</div><div class="page-tools"><button data-action="page-rename">${icon('settings',14)}Rename page</button><button data-action="page-duplicate">${icon('copy',14)}Duplicate page</button><button data-action="page-home" ${active().filename==='index.html'?'disabled':''}>${icon('check',14)}Make home page</button><button data-action="page-delete" ${project.pages.length===1?'disabled':''}>${icon('trash',14)}Delete page</button></div><p class="layer-note">Each page has its own HTML, CSS and JavaScript. Use the source scope selector for shared styles and scripts.</p><p class="layer-note">Link pages using their filenames, such as <code>about.html</code>. Try the links in Preview.</p>`;
}
function switchPage(id: string, hash = '') {
  if(!project.pages.some(page=>page.id===id))return;
  flushCode();project.activePageId=id;if(project.files)project.activeFile=project.pages.find(page=>page.id===id)!.filename;previewHash=hash;selected='';normalize();update();
}
function rewriteLinks(mapping: Record<string,string>) {
  for(const page of project.pages){
    const old=Object.keys(mapping).find(name=>mapping[name]===page.filename)||page.filename;
    const d=new DOMParser().parseFromString(page.html,'text/html');
    for(const el of d.querySelectorAll('*'))for(const attr of ['href','src','poster','xlink:href']){
      const value=el.getAttribute(attr);if(!value)continue;const ref=resolvePath(value,old);if(!ref)continue;
      if(mapping[ref.path]||old!==page.filename)el.setAttribute(attr,relativePath(page.filename,mapping[ref.path]||ref.path)+ref.suffix);
    }
    if(old!==page.filename){for(const attrs of [page.bodyAttributes,page.htmlAttributes])if(attrs?.style)attrs.style=rebaseCSS(attrs.style,old,page.filename);page.css=rebaseCSS(page.css,old,page.filename);for(const el of d.querySelectorAll('[style]'))el.setAttribute('style',rebaseCSS(el.getAttribute('style')!,old,page.filename));}
    page.html=d.body.innerHTML;
  }
  syncWorkspacePages(project,mapping);
}
function renamePage(filename: string, title=active().title) {
  validateFilename(project,filename,active().id);
  if(active().filename==='index.html'&&filename!=='index.html')throw new Error('Make another page the home page before renaming index.html.');
  remember();const old=active().filename;active().filename=filename;active().title=title;rewriteLinks({[old]:filename});update();
}
function makeHome() {
  if(active().filename==='index.html')return;
  remember();const old=active().filename, home=project.pages.find(p=>p.filename==='index.html');
  const mapping:Record<string,string>={[old]:'index.html'};
  if(home){mapping[home.filename]=old;home.filename=old;}
  active().filename='index.html';rewriteLinks(mapping);update();
}
function editPageDialog(duplicate=false, rename=false) {
  flushCode();
  if(!rename&&project.pages.length>=100){toast('A project can contain up to 100 pages.');return;}
  const m=$<HTMLDialogElement>('#modal');m.onclose=null;
  const base=active(),filename=rename?base.filename:nextFilename(project,duplicate?base.filename.replace(/\.html?$/i,'')+'-copy':'page');
  m.innerHTML=`<form id="page-form"><span class="modal-symbol">◈</span><h2>${rename?'Rename page':duplicate?'Duplicate page':'A new page.'}</h2><label class="property-field"><span>Page title</span><input id="page-title-input" maxlength="150" value="${esc(rename?base.title:duplicate?base.title+' copy':'New page')}" required></label><label class="property-field"><span>HTML filename</span><input id="page-filename-input" maxlength="240" value="${esc(filename)}" required></label><p id="page-error" role="alert"></p><p>Each page has its own sources and uses your shared styles and scripts.${rename?' Internal page links are updated automatically.':''}</p><div class="modal-actions"><button type="button" data-action="dismiss-modal">Cancel</button><button class="primary" type="submit">${rename?'Save changes':duplicate?'Duplicate page':'Create page'}</button></div></form>`;
  $('#page-form').addEventListener('submit',e=>{
    e.preventDefault();const name=$<HTMLInputElement>('#page-filename-input').value.trim(), title=$<HTMLInputElement>('#page-title-input').value.trim();
    try{
      if(rename)renamePage(name,title);
      else{validateFilename(project,name);remember();const page=duplicate?{...structuredClone(base),id:crypto.randomUUID(),filename:name,title}:createPage(name,title);project.pages.push(page);project.activePageId=page.id;if(project.files){if(duplicate&&project.files[base.filename])project.files[page.filename]=project.files[base.filename];project.activeFile=page.filename;}selected='';normalize();update();}
      m.close();
    }catch(error){$('#page-error').textContent=(error as Error).message;}
  });m.returnValue='';m.showModal();
}
function deletePageDialog() {
  if(project.pages.length===1)return;
  const id=active().id, title=active().title;
  const m=$<HTMLDialogElement>('#modal');m.onclose=null;
  m.innerHTML=`<form method="dialog"><h2>Delete ${esc(title)}?</h2><p>This removes the page and its local sources. Undo can restore it. Links to a deleted page may need updating. If it is the home page, another page becomes index.html.</p><div class="modal-actions"><button value="cancel">Keep page</button><button class="primary" value="delete">Delete page</button></div></form>`;
  m.onclose=()=>{if(m.returnValue!=='delete')return;remember();const removed=project.pages.find(p=>p.id===id)!;project.pages=project.pages.filter(p=>p.id!==id);project.activePageId=project.pages[0].id;selected='';if(removed.filename==='index.html'){const old=active().filename;active().filename='index.html';rewriteLinks({[old]:'index.html'});}normalize();update();m.onclose=null;};m.returnValue='';m.showModal();
}

function doc() { return new DOMParser().parseFromString(active().html, 'text/html'); }
function normalize() { const d=doc(); d.body.querySelectorAll('*').forEach(el=>{if(!el.hasAttribute('data-ugid')) el.setAttribute('data-ugid', `u${Date.now().toString(36)}${idCounter++}`);}); active().html=d.body.innerHTML; }
normalize();
function label(el: Element) { return el.getAttribute('role')==='img'&&el.getAttribute('aria-label')?el.getAttribute('aria-label')! : el.id ? `#${el.id}` : el.classList.length ? `${el.tagName.toLowerCase()}.${el.classList[0]}` : el.tagName.toLowerCase(); }
function snapshot() { return JSON.stringify(project); }
function remember() { flushCode(); past.push(snapshot()); if(past.length>80) past.shift(); future=[]; }
function persist() { dirty=workspace?workspaceChanges().changed+workspaceChanges().deleted>0:true; $('#save-state').textContent='Saved to this device'; try { localStorage.setItem('umbra-project',snapshot()); if(workspace){const changes=workspaceChanges();$('#save-state').textContent=changes.changed+changes.deleted?`${changes.changed} modified, ${changes.deleted} deleted`:'Workspace files saved';} } catch { $('#save-state').textContent='Recovery storage unavailable'; } }
function update() { syncWorkspacePages(project); renderPages(); $<HTMLInputElement>('#project-name').value=project.name; persist(); renderCanvas(); renderLayers(); renderInspector(); updateHistory(); if(mode==='code')renderCode(); }
function updateHistory() { $<HTMLButtonElement>('[data-action="undo"]').disabled=!past.length; $<HTMLButtonElement>('[data-action="redo"]').disabled=!future.length; }
function toast(message:string) { $('#toast').textContent=message; $('#toast').hidden=false; setTimeout(()=>$('#toast').hidden=true,3500); }
function renderCanvas() { void renderCanvasDocument().catch(error=>toast(`Preview: ${error.message}`)); }
async function renderCanvasDocument() {
  const epoch=++renderEpoch;
  const origin=window.umbra?.preview?await window.umbra.preview(exportFiles(project),workspace?.id):'';
  if(epoch!==renderEpoch)return;
  const iframe=$<HTMLIFrameElement>('#canvas');
  const nonce = crypto.randomUUID().replaceAll('-','');
  if(mode==='preview'&&origin){iframe.removeAttribute('srcdoc');iframe.src=origin+active().filename.split('/').map(encodeURIComponent).join('/')+previewHash;return;}
  if(mode==='preview') {
    const navigation=`document.addEventListener('click',e=>{const anchor=e.target.closest('a[href]');if(!anchor)return;const href=anchor.getAttribute('href');if(!href||/^(?:[a-z][a-z\\d+.-]*:|\\/\\/|#|\\?)/i.test(href))return;try{const url=new URL(href,${JSON.stringify('https://umbra.local/'+active().filename.split('/').map(encodeURIComponent).join('/'))});let name=decodeURIComponent(url.pathname.slice(1));if(!name||name.endsWith('/'))name+='index.html';const page=${JSON.stringify(project.pages.map(p=>({id:p.id,filename:p.filename})))}.find(p=>p.filename===name);if(page){e.preventDefault();parent.postMessage({session:${JSON.stringify(session)},type:'navigate',id:page.id,hash:url.hash},'*');}}catch{}});try{document.getElementById(decodeURIComponent(${JSON.stringify(previewHash.slice(1))}))?.scrollIntoView();}catch{}`;
    iframe.srcdoc=standalone(project).replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline' data: https: http://*.localhost:*; img-src data: blob: https: http://*.localhost:*; font-src data: https: http://*.localhost:*; script-src 'unsafe-inline' data: https:; media-src data: blob: https:; connect-src 'none'; form-action 'none';">`).replace(/<\/body><\/html>$/,`<script>${navigation}</script></body></html>`);
    return;
  }
  const d=doc();
  let originalHead='';if(project.files){const full=new DOMParser().parseFromString(project.files[active().filename]||'','text/html');full.head.querySelectorAll('script,base,meta[http-equiv]').forEach(el=>el.remove());originalHead=full.head.innerHTML;}
  const base=origin?`<base href="${origin+active().filename.split('/').map(encodeURIComponent).join('/')}">`:'';
  d.querySelectorAll('script,iframe,object,embed,base,meta,link[rel="stylesheet"]').forEach(e=>e.remove());
  d.querySelectorAll('*').forEach(el=>{ for(const attr of [...el.attributes]) if(attr.name.startsWith('on') || attr.name==='srcdoc') el.removeAttribute(attr.name); if(el.getAttribute('data-ugid')===selected) el.setAttribute('data-umbra-selected',''); });
  const bridge=`const handle=document.createElement('div');handle.dataset.resizeHandle='';document.body.append(handle);const place=()=>{const el=document.querySelector('[data-umbra-selected]');handle.style.display=el?'block':'none';if(el){const r=el.getBoundingClientRect();handle.style.left=(r.right-6)+'px';handle.style.top=(r.bottom-6)+'px';}};window.addEventListener('scroll',place,true);window.addEventListener('resize',place);const session=${JSON.stringify(session)};const send=(type,values={})=>parent.postMessage({session,type,...values},'*');const target=e=>e.target.closest('[data-ugid]');window.addEventListener('message',e=>{if(e.source!==parent||e.data?.session!==session||!['selection','replay','position-request'].includes(e.data.type))return;if(e.data.type==='position-request'){const el=[...document.querySelectorAll('[data-ugid]')].find(x=>x.dataset.ugid===e.data.id);if(el)send('position',{id:el.dataset.ugid,left:el.offsetLeft,top:el.offsetTop});return;}if(e.data.type==='replay'){const el=[...document.querySelectorAll('[data-ugid]')].find(x=>x.dataset.ugid===e.data.id);if(el){const value=el.style.animation;el.style.animation='none';void el.offsetWidth;el.style.animation=value;}return;}document.querySelectorAll('[data-umbra-selected]').forEach(el=>el.removeAttribute('data-umbra-selected'));const el=[...document.querySelectorAll('[data-ugid]')].find(el=>el.dataset.ugid===e.data.id);if(el)el.setAttribute('data-umbra-selected','');document.querySelectorAll('[data-ugid]').forEach(x=>x.draggable=false);if(el)el.draggable=false;place();});document.addEventListener('dragstart',e=>{const el=target(e);if(!el||!e.dataTransfer)return;e.dataTransfer.setData('umbra/layer',el.dataset.ugid);e.dataTransfer.effectAllowed='move';});document.addEventListener('click',e=>{if(e.target.isContentEditable)return;e.preventDefault();const el=target(e);if(el)send('select',{id:el.dataset.ugid});});document.addEventListener('dblclick',e=>{e.preventDefault();const el=target(e);if(el&&el.namespaceURI!=='http://www.w3.org/2000/svg'&&!el.children.length&&!['IMG','INPUT','HR','BR'].includes(el.tagName)&&el.getAttribute('role')!=='img'){el.contentEditable='true';el.focus();el.addEventListener('blur',()=>send('text',{id:el.dataset.ugid,text:el.textContent}),{once:true});}});document.addEventListener('dragover',e=>{e.preventDefault();e.dataTransfer.dropEffect='copy';const el=target(e);document.querySelectorAll('[data-drop]').forEach(x=>x.removeAttribute('data-drop'));if(el)el.setAttribute('data-drop','');});document.addEventListener('dragleave',e=>{if(e.target.nodeType===1)e.target.removeAttribute('data-drop');});document.addEventListener('drop',e=>{e.preventDefault();const el=target(e);send('drop',{id:el?.dataset.ugid,element:e.dataTransfer.getData('umbra/element'),asset:e.dataTransfer.getData('umbra/asset'),layer:e.dataTransfer.getData('umbra/layer'),x:e.clientX+scrollX,y:e.clientY+scrollY});});document.addEventListener('pointerdown',e=>{if(!e.target.matches('[data-resize-handle]'))return;e.preventDefault();e.stopPropagation();const el=document.querySelector('[data-umbra-selected]');if(!el)return;const box=el.getBoundingClientRect(),x=e.clientX,y=e.clientY;const move=ev=>{el.style.width=Math.max(24,Math.round(box.width+ev.clientX-x))+'px';el.style.height=Math.max(24,Math.round(box.height+ev.clientY-y))+'px';place();};const up=()=>{document.removeEventListener('pointermove',move);document.removeEventListener('pointerup',up);send('resize',{id:el.dataset.ugid,width:el.style.width,height:el.style.height});};document.addEventListener('pointermove',move);document.addEventListener('pointerup',up,{once:true});});document.addEventListener('pointerdown',e=>{const el=e.target.closest('[data-umbra-selected]');if(e.button!==0||!el||e.target.isContentEditable)return;e.preventDefault();const x=e.clientX,y=e.clientY,rawLeft=parseFloat(el.style.left),rawTop=parseFloat(el.style.top),left=Number.isFinite(rawLeft)?rawLeft:el.offsetLeft,top=Number.isFinite(rawTop)?rawTop:el.offsetTop;let moved=false;const move=ev=>{const dx=ev.clientX-x,dy=ev.clientY-y;if(Math.abs(dx)+Math.abs(dy)<3&&!moved)return;if(!moved&&getComputedStyle(el).position!=='absolute'){el.style.position='absolute';el.style.left=Math.round(left)+'px';el.style.top=Math.round(top)+'px';}moved=true;el.style.left=Math.round(left+dx)+'px';el.style.top=Math.round(top+dy)+'px';place();};const up=()=>{document.removeEventListener('pointermove',move);document.removeEventListener('pointerup',up);document.removeEventListener('pointercancel',up);if(moved)send('move',{id:el.dataset.ugid,left:el.style.left,top:el.style.top});};document.addEventListener('pointermove',move);document.addEventListener('pointerup',up,{once:true});document.addEventListener('pointercancel',up,{once:true});});document.addEventListener('keydown',e=>{if(e.target.isContentEditable&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();e.target.blur();}if(!e.target.isContentEditable)send('key',{key:e.key,ctrl:e.ctrlKey||e.metaKey,shift:e.shiftKey});});requestAnimationFrame(place);`;
  iframe.srcdoc=`<!doctype html><html${attributes({lang:'en',...active().htmlAttributes},true)}><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob: https: http://*.localhost:*; font-src data: https: http://*.localhost:*; style-src 'unsafe-inline' data: https: http://*.localhost:*; script-src 'nonce-${nonce}'; form-action 'none';">${base}${originalHead}<style>${(embedCSS(project.css,sharedAsset(project,'css'),project.assets||{})+'\n'+embedCSS(active().css,active().filename,project.assets||{})).replace(/<\/style/gi,'<\\/style')}</style><style>[data-ugid]{cursor:default}[data-ugid]:hover{outline:1px dashed #8b5cf699;outline-offset:2px}[data-umbra-selected]{outline:2px solid #8b5cf6!important;outline-offset:3px}[data-umbra-selected][style*='position: absolute']{cursor:move!important}[data-resize-handle]{position:fixed;width:12px;height:12px;background:#8b5cf6;border:2px solid white;border-radius:3px;z-index:2147483647;cursor:nwse-resize;display:none}[data-drop]{outline:2px dashed #8b5cf6!important;background-color:#8b5cf61a!important}[contenteditable=true]{cursor:text;min-width:20px}html{scrollbar-width:thin;scrollbar-color:#c7c3d0 transparent}</style></head><body${attributes(active().bodyAttributes?{...active().bodyAttributes,...(active().bodyAttributes?.style?{style:embedCSS(active().bodyAttributes!.style,active().filename,project.assets||{})}:{})}:{},true)}>${embedHTML(d.body.innerHTML,active().filename,project.assets)}<script nonce="${nonce}">${bridge}</script></body></html>`;
}
function renderLayers() {
  const d=doc(); const nodes=[...d.body.querySelectorAll('[data-ugid]')]; $('#layer-count').textContent=String(nodes.length);
  const tree=(parent:Element,depth=0):string=>[...parent.children].filter(e=>!['SCRIPT','STYLE'].includes(e.tagName)).map(el=>`<button class="layer ${el.getAttribute('data-ugid')===selected?'selected':''}" style="padding-left:${12+depth*13}px" draggable="true" data-layer="${el.getAttribute('data-ugid')}"><span class="layer-branch">${el.children.length?icon('down',11):''}</span>${icon(/H[1-6]/.test(el.tagName)?'heading':el.tagName==='P'?'text':el.tagName==='IMG'?'image':'box',13)}<span>${esc(label(el))}</span></button>${tree(el,depth+1)}`).join('');
  $('#layer-tree').innerHTML=tree(d.body)||'<p class="empty-layers">Add your first element to get started.</p>';
}
function field(name:string,title:string,value:string,type='text',placeholder='auto') { return `<label class="property-field"><span>${title}</span><input data-property="${name}" type="${type}" value="${esc(value)}" placeholder="${placeholder}" ${name==='href'?'list="site-page-links"':''}></label>`; }
function motionEditor(id:string):string {
  const motion=readMotion(active().css,id);
  if(!motion)return `<section class="inspector-section motion-editor"><div class="section-label">KEYFRAMES</div><p class="motion-hint">Animate position, scale, rotation and opacity.</p><button type="button" data-motion-action="create">Add animation</button></section>`;
  const number=(key:keyof MotionFrame,value:number,index:number,label:string,step='1')=>`<label><span>${label}</span><input type="number" data-motion-frame="${index}" data-motion-key="${key}" value="${value}" step="${step}"></label>`;
  return `<section class="inspector-section motion-editor"><div class="section-label">KEYFRAMES</div><div class="motion-timing"><label>Duration <input type="number" min="1" max="60000" data-motion-setting="duration" value="${motion.duration}"> ms</label><label>Delay <input type="number" min="0" max="60000" data-motion-setting="delay" value="${motion.delay}"> ms</label><label>Repeat <select data-motion-setting="iterations">${[1,2,3,0].map(n=>`<option value="${n}" ${motion.iterations===n?'selected':''}>${n||'Forever'}</option>`).join('')}</select></label><label>Easing <select data-motion-setting="easing">${['linear','ease','ease-in','ease-out','ease-in-out'].map(v=>`<option value="${v}" ${motion.easing===v?'selected':''}>${v}</option>`).join('')}</select></label></div><div class="motion-timeline">${motion.frames.map((f,i)=>`<div class="motion-stop"><div class="motion-stop-head"><strong>${f.offset}%</strong>${number('offset',f.offset,i,'At')}${motion.frames.length>2?`<button type="button" data-motion-action="remove" data-motion-index="${i}" title="Remove keyframe">×</button>`:''}</div><div class="motion-frame-grid">${number('x',f.x,i,'X px')}${number('y',f.y,i,'Y px')}${number('scale',f.scale,i,'Scale','0.1')}${number('rotate',f.rotate,i,'Rotate °')}${number('opacity',f.opacity,i,'Opacity','0.1')}</div></div>`).join('')}</div><div class="motion-actions"><button type="button" data-motion-action="add">+ Keyframe</button><button type="button" data-motion-action="play">Play</button><button type="button" data-motion-action="delete">Remove animation</button></div></section>`;
}
function changeMotion(action:(motion:Motion|null)=>Motion|null) {
  if(!selected)return;
  const motion=action(readMotion(active().css,selected));
  remember();
  active().css=writeMotion(active().css,selected,motion);
  const d=doc(),el=[...d.querySelectorAll('[data-ugid]')].find(x=>x.getAttribute('data-ugid')===selected) as HTMLElement|undefined;
  if(el){if(motion)el.style.animation=animationValue(selected,motion);else el.style.removeProperty('animation');active().html=d.body.innerHTML;}
  update();
}
function renderInspector() {
  const el=doc().querySelector<HTMLElement>(`[data-ugid="${selected}"]`);
  $('#selection-status').textContent=el?label(el):'No element selected';
  if(!el) { $('#inspector-content').innerHTML=`<div class="inspector-empty"><div class="selection-art">${icon('cursor',28)}<span></span></div><h3>Make it your own.</h3><p>Select an element on the canvas<br>to fine-tune every little detail.</p></div><div class="inspector-section"><div class="section-label">PAGE SETTINGS</div>${field('page-title','Page title',active().title)}${field('page-filename','Filename',active().filename)}<div class="page-info">${icon('file',15)}<div><strong>${esc(active().filename)}</strong><span>${active().filename==='index.html'?'Home page':'Website page'}</span></div><span class="file-badge">HTML</span></div></div><div class="inspector-tip"><span>✦</span><h4>From idea to interface.</h4><p>Build visually. Refine in code.<br>Every detail is yours to shape.</p></div>`; return; }
  $('#inspector-content').innerHTML=`<div class="selected-heading"><span class="selected-icon">${icon('box',19)}</span><div><strong>${esc(el.tagName.toLowerCase())}</strong><small>${esc(label(el))}</small></div>${btn('duplicate','copy','Duplicate element')}${btn('delete','trash','Delete element')}</div><section class="inspector-section"><div class="section-label">IDENTITY</div>${field('id','ID',el.id,'text','element-id')}${field('class','Class',el.getAttribute('class')||'','text','class-name')}${!el.children.length&&el.getAttribute('role')!=='img'&&!['IMG','HR','INPUT','BR'].includes(el.tagName)?`<label class="property-field"><span>Text content</span><textarea data-property="text">${esc(el.textContent||'')}</textarea></label>`:''}${el.tagName==='A'?field('href','Link URL',el.getAttribute('href')||'','text','https://example.com'):''}${el.tagName==='IMG'?field('src','Image URL',el.getAttribute('src')||'','text','https://…')+field('alt','Alt text',el.getAttribute('alt')||''):''}</section><section class="inspector-section"><div class="section-label">LAYOUT</div><label class="property-field"><span>Display</span><select data-property="style:display">${['','block','flex','grid','inline','inline-block','none'].map(v=>`<option value="${v}" ${el.style.display===v?'selected':''}>${v||'From stylesheet'}</option>`).join('')}</select></label><div class="field-row">${field('style:width','Width',el.style.width)}${field('style:height','Height',el.style.height)}</div>${field('style:padding','Padding',el.style.padding,'text','e.g. 24px')}${field('style:margin','Margin',el.style.margin,'text','e.g. 0 auto')}${field('style:gap','Gap',el.style.gap,'text','e.g. 16px')}<label class="property-field"><span>Position</span><select data-property="position-mode"><option value="flow" ${el.style.position!=='absolute'?'selected':''}>Page flow</option><option value="free" ${el.style.position==='absolute'?'selected':''}>Freeform</option></select></label>${el.style.position==='absolute'?`<div class="field-row">${field('style:left','X',el.style.left,'text','0px')}${field('style:top','Y',el.style.top,'text','0px')}</div>${field('style:z-index','Layer order',el.style.zIndex,'number','1')}`:''}</section><section class="inspector-section"><div class="section-label">APPEARANCE</div><div class="field-row">${field('style:color','Text color',el.style.color,'text','#25271f')}${field('style:background','Background',el.style.background,'text','transparent')}</div><div class="field-row">${field('style:font-size','Font size',el.style.fontSize,'text','e.g. 24px')}${field('style:border-radius','Radius',el.style.borderRadius,'text','e.g. 12px')}</div>${field('style:border','Border',el.style.border,'text','e.g. 1px solid #ddd')}${field('style:opacity','Opacity',el.style.opacity,'number','1')}${field('style:box-shadow','Shadow',el.style.boxShadow,'text','0 8px 24px #0002')}${field('style:transform','Transform',el.style.transform,'text','rotate(5deg)')}<div class="section-label">MOTION</div>${field('style:transition','Transition',el.style.transition,'text','all 300ms ease')}${field('style:animation','Animation',el.style.animation,'text','name 1s ease infinite')}${el.namespaceURI==='http://www.w3.org/2000/svg'?field('style:fill','SVG fill',el.style.fill,'text','currentColor')+field('style:stroke','SVG stroke',el.style.stroke,'text','none'):''}</section>${motionEditor(selected)}<datalist id="site-page-links">${project.pages.map(page=>`<option value="${esc(page.filename)}">${esc(page.title)}</option>`).join('')}</datalist><div class="property-note">Styles here override the stylesheet.<br>Use Code for media queries and advanced CSS.</div>`;
}
function mutate(action:(d:Document)=>void) { remember(); const d=doc(); action(d); active().html=d.body.innerHTML; normalize(); update(); }
function select(id:string) { if(pendingPosition){$<HTMLIFrameElement>('#canvas').removeEventListener('load',pendingPosition.request);pendingPosition=null;}selected=id; $<HTMLIFrameElement>('#canvas').contentWindow?.postMessage({session,type:'selection',id}, '*'); renderInspector(); renderLayers(); }
function insert(type:string,targetId=selected,point?:{x:number;y:number}) {
  if(!library.some(e=>e.type===type)) return;
  const blocks:Record<string,string>={ section:'<section style="padding:48px 32px;min-height:140px;background:#e8e7e2"><h2>Your next big idea</h2><p>Something wonderful starts here.</p></section>',container:'<div style="display:flex;gap:16px;padding:24px;min-height:100px;border:1px dashed #a6a49b"><p>A little room to create.</p></div>',heading:'<h2 style="font-size:36px;margin:24px 0">Make a little magic.</h2>',text:'<p style="font-size:16px;line-height:1.7;margin:16px 0">Every great website starts with a story. This is yours.</p>',button:'<button style="padding:14px 24px;background:#8b5cf6;color:white;border:0;border-radius:8px;cursor:pointer">Let’s get started ↗</button>',image:'<img alt="Abstract lavender landscape" style="width:100%;max-width:600px;border-radius:12px;display:block" src="data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'800\' height=\'440\' viewBox=\'0 0 800 440\'%3E%3Crect width=\'800\' height=\'440\' fill=\'%23251e38\'/%3E%3Ccircle cx=\'570\' cy=\'150\' r=\'80\' fill=\'%23b9a1ff\'/%3E%3Cpath d=\'M0 440V350L230 120 480 440M300 440 580 220 800 410V440\' fill=\'%238b5cf6\'/%3E%3C/svg%3E">',link:'<a href="https://example.com" style="color:#8b5cf6;display:inline-block;margin:16px 0">Discover something new ↗</a>',divider:'<hr style="border:0;border-top:1px solid #d0cdd7;margin:32px 0">',rectangle:'<div role="img" aria-label="Rectangle" style="position:absolute;left:80px;top:80px;width:180px;height:120px;background:#8b5cf6;z-index:1"></div>',ellipse:'<div role="img" aria-label="Ellipse" style="position:absolute;left:80px;top:80px;width:160px;height:160px;border-radius:50%;background:#8b5cf6;z-index:1"></div>',diamond:'<div role="img" aria-label="Diamond" style="position:absolute;left:80px;top:80px;width:160px;height:160px;clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%);background:#8b5cf6;z-index:1"></div>'};
  mutate(d=>{const holder=d.createElement('template');holder.innerHTML=blocks[type];const el=holder.content.firstElementChild!;el.setAttribute('data-ugid',`u${Date.now().toString(36)}${idCounter++}`);const free=['rectangle','ellipse','diamond'].includes(type);if(free&&point){(el as HTMLElement).style.left=`${Math.max(0,Math.round(point.x))}px`;(el as HTMLElement).style.top=`${Math.max(0,Math.round(point.y))}px`;}const target=free?null:d.querySelector(`[data-ugid="${targetId}"]`);if(target&&isContainer(target))target.append(el);else if(target)target.after(el);else d.body.append(el);selected=el.getAttribute('data-ugid')!;}); toast(`${library.find(e=>e.type===type)!.name} added`);
}
function isContainer(el:Element) { return ['DIV','SECTION','MAIN','HEADER','FOOTER','NAV','ARTICLE','ASIDE','UL','OL'].includes(el.tagName); }
function moveLayer(id:string,target:string) { if(id===target)return; mutate(d=>{const el=d.querySelector(`[data-ugid="${id}"]`), dest=d.querySelector(`[data-ugid="${target}"]`); if(!el||!dest||el.contains(dest))return;if(isContainer(dest))dest.append(el);else dest.after(el);selected=id;}); }
function undo(redo=false) { flushCode(); const source=redo?future:past, dest=redo?past:future; if(!source.length)return;dest.push(snapshot());project=parseProject(source.pop()!);selected='';update();if(mode==='code')renderCode(); }
function setMode(next: typeof mode) { flushCode();mode=next;document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('active',b.getAttribute('data-mode')===mode));$('#canvas-stage').hidden=mode==='code';$('#code-area').hidden=mode!=='code';$('.inspector').classList.toggle('preview-inspector',mode==='preview');$('#view-label').textContent=mode==='preview'?'Interactive preview':mode==='code'?'Source editor':'Design canvas';$('#canvas-state').textContent=mode==='preview'?'INTERACTIVE PREVIEW':'LIVE CANVAS';$('#canvas-help').textContent=mode==='preview'?'JavaScript enabled · Sandboxed preview':'Click to select · Drag to move freely · Drag corner to resize';if(mode==='code')renderCode();else renderCanvas(); }
function setDevice(next:string) { device=next;$('#canvas-frame').style.width=next==='phone'?'390px':next==='tablet'?'768px':'100%';document.querySelectorAll('[data-device]').forEach(b=>b.classList.toggle('active',b.getAttribute('data-device')===next));$('#canvas-caption').textContent=next.toUpperCase();requestAnimationFrame(updateSize); }
function updateSize() { $('#viewport-size').textContent=`${Math.round($('#canvas-frame').getBoundingClientRect().width)} px`; }
function renderCode() { renderFileExplorer();updateSourceLabels();const binary=!!project.files&&project.files[currentFile(project)]===undefined;$('.code-editor').hidden=binary;$('#file-asset-preview').hidden=!binary;if(binary){const asset=project.assets?.[currentFile(project)];$('#file-asset-preview').innerHTML=asset?.mime.startsWith('image/')?`<img src="${dataURL(asset)}" alt="${esc(currentFile(project))}">`:`<p>${esc(currentFile(project))}</p><p>Binary asset. Edit it externally, then reload the folder.</p>`;} $<HTMLTextAreaElement>('#source').value=sourceValue();$('#source').setAttribute('aria-label',`${language.toUpperCase()} source code`);$('#language-label').textContent=language.toUpperCase();document.querySelectorAll('[data-language]').forEach(b=>b.classList.toggle('active',b.getAttribute('data-language')===language));lineNumbers(); }
function lineNumbers() { const area=$<HTMLTextAreaElement>('#source');$('#line-numbers').textContent=Array.from({length:area.value.split('\n').length},(_,i)=>i+1).join('\n');const lines=area.value.slice(0,area.selectionStart).split('\n');$('#cursor-position').textContent=`Ln ${lines.length}, Col ${lines.at(-1)!.length+1}`; }
function flushCode() { if(!codeTimer)return; clearTimeout(codeTimer);codeTimer=undefined; const value=$<HTMLTextAreaElement>('#source').value;if(project.files){const name=currentFile(project);project.files[name]=value;refreshPage(project,name);if(project.assets?.[name])project.assets[name].data=encodeBytes(new TextEncoder().encode(value));normalize();}else if(language==='html')active().html=value;else (sourceScope==='page'?active():project)[language]=value; if(language==='html')normalize();persist();renderLayers();renderInspector();updateHistory(); }
function showMenu(kind:string,anchor:HTMLElement) {
  const items: Record<string,string>={import:`<div class="menu-caption">BRING YOUR WEBSITE INTO UMBRA</div><button data-action="import-files">${icon('file')}Import files</button><button data-action="import-folder">${icon('folder')}Open folder workspace</button>`,project:`<button data-action="new">${icon('plus')}New project <kbd>Ctrl N</kbd></button><button data-action="open">${icon('folder')}Open project <kbd>Ctrl O</kbd></button><button data-action="save">${icon('save')}Save project <kbd>Ctrl S</kbd></button>`,export:`<div class="menu-caption">TAKE YOUR WEBSITE WITH YOU</div><button data-action="export-files">${icon('folder')}HTML, CSS & JavaScript</button><button data-action="export-html">${icon('file')}Current page as single HTML</button>`};
  const p=$('#popover');p.innerHTML=items[kind];const r=anchor.getBoundingClientRect();p.style.top=`${r.bottom+8}px`;p.style.left=`${Math.min(r.left,innerWidth-290)}px`;p.hidden=false;
}
async function download(kind:string,content:string,name:string) { if(window.umbra)return window.umbra.saveFile(kind,content); const a=document.createElement('a');const url=URL.createObjectURL(new Blob([content],{type:kind==='project'?'application/json':'text/html'}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return true; }
async function saveProject() { if(workspace){await saveWorkspace();return;}flushCode();if(await download('project',JSON.stringify(project,null,2),`${project.name.replace(/[^a-z0-9_-]/gi,'-')}.umbra`)){dirty=false;$('#save-state').textContent='Project file saved';toast('Project saved');} }
async function loadProject(raw:string) { const next=parseProject(raw);workspace=null;past=[];future=[];project=next;selected='';normalize();$('#project-name').setAttribute('value',project.name);$<HTMLInputElement>('#project-name').value=project.name;update();if(mode==='code')renderCode();toast('Project opened'); }
function confirmNew() { const m=$<HTMLDialogElement>('#modal');m.innerHTML=`<form method="dialog"><span class="modal-symbol">◈</span><h2>A fresh start.</h2><p>Create a blank website? Your current project recovery will be replaced. Save a project file to keep it.</p><div class="modal-actions"><button value="cancel">Keep working</button><button type="button" data-action="save">Save project</button><button class="primary" value="new">Start fresh ${icon('arrow')}</button></div></form>`;m.onclose=()=>{if(m.returnValue==='new'){remember();workspace=null;project=parseProject(JSON.stringify({version:1,name:'Untitled website',html:'<main style="min-height:100vh;padding:48px"><h1>Your next big idea.</h1><p>Drag an element here and make it yours.</p></main>',css:'* { box-sizing: border-box; }\nbody { margin: 0; font-family: Arial, sans-serif; background: #faf9f6; color: #25271f; }\n',js:'// Make something interactive.\n'}));selected='';$<HTMLInputElement>('#project-name').value=project.name;normalize();update();if(mode==='code')renderCode();}};m.returnValue='';m.showModal(); }
async function action(name:string,anchor?:HTMLElement) {
  try {
    if(['minimize','maximize','close'].includes(name)){if(window.umbra)await window.umbra.windowAction(name);else if(name==='maximize')document.fullscreenElement?await document.exitFullscreen():await document.documentElement.requestFullscreen();else toast('Window controls are available in the Electron app.');return;}
    if(name==='project-menu'||name==='export') { flushCode();showMenu(name==='export'?'export':'project',anchor!);return; }
    $('#popover').hidden=true;
    if(name==='dismiss-modal')$<HTMLDialogElement>('#modal').close();
    if(name==='save')await saveProject();
    if(name==='reload-workspace')await reloadWorkspace();
    if(name==='import'){showMenu('import',anchor!);return;}
    if(name==='import-files')$<HTMLInputElement>('#import-files').click();
    if(name==='import-folder')await chooseFolder();
    if(name==='new')confirmNew();
    if(name==='page-add'||name==='page-duplicate')editPageDialog(name==='page-duplicate');
    if(name==='page-rename')editPageDialog(false,true);
    if(name==='page-delete')deletePageDialog();
    if(name==='page-home')makeHome();
    if(name==='open'){if(window.umbra){const raw=await window.umbra.openProject();if(raw)await loadProject(raw);}else $<HTMLInputElement>('#open-file').click();}
    if(name==='undo')undo();if(name==='redo')undo(true);
    if(name==='fit')setDevice('desktop');
    if(name==='delete'&&selected){const removed=selected;mutate(d=>{d.querySelector(`[data-ugid="${removed}"]`)?.remove();selected='';active().css=writeMotion(active().css,removed,null);});}
    if(name==='duplicate'&&selected)mutate(d=>{const el=d.querySelector(`[data-ugid="${selected}"]`);if(!el)return;const clone=el.cloneNode(true) as Element;[clone,...clone.querySelectorAll('*')].forEach(e=>{e.removeAttribute('data-ugid');e.removeAttribute('id');});el.after(clone);});
    if(name==='export-html'){flushCode();if(await download('html',standalone(project),active().filename))toast('Standalone HTML exported');}
    if(name==='export-files'){flushCode();const files=exportFiles(project);if(window.umbra){if(await window.umbra.exportFiles(files))toast(`Exported ${project.pages.length} page(s) and website sources`);}else{const archive=createZip(files),url=URL.createObjectURL(new Blob([archive.buffer],{type:'application/zip'}));const link=document.createElement('a');link.href=url;link.download=`${project.name.replace(/[^a-z0-9_-]/gi,'-')||'website'}.zip`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Website ZIP exported with pages and assets.');}}
    if(name==='help'){const m=$<HTMLDialogElement>('#modal');m.innerHTML=`<form method="dialog"><span class="modal-symbol">✦</span><h2>A few handy shortcuts.</h2><div class="shortcut-list"><span>Save project<kbd>Ctrl / ⌘ S</kbd></span><span>Open project<kbd>Ctrl / ⌘ O</kbd></span><span>New project<kbd>Ctrl / ⌘ N</kbd></span><span>Undo / redo<kbd>Ctrl / ⌘ Z / ⇧ Z</kbd></span><span>Duplicate element<kbd>Ctrl / ⌘ D</kbd></span><span>Delete element<kbd>Delete</kbd></span><span>Deselect<kbd>Esc</kbd></span></div><p>Drag blocks onto the canvas. Double-click text to edit. Switch to Preview to try your JavaScript.</p><button class="primary">Back to creating ${icon('arrow')}</button></form>`;m.returnValue='';m.showModal();}
  } catch(e) { toast(e instanceof Error?e.message:'That operation could not be completed.'); }
}

document.addEventListener('click',e=>{
 const target=e.target as HTMLElement;const a=target.closest<HTMLElement>('[data-action]');if(a){void action(a.dataset.action!,a);return;}if(!target.closest('#popover'))$('#popover').hidden=true;
 const m=target.closest<HTMLElement>('[data-mode]');if(m)setMode(m.dataset.mode as typeof mode);
 const l=target.closest<HTMLElement>('[data-left]');if(l){leftTab=l.dataset.left!;$('#files-panel').hidden=leftTab!=='files';$('#assets-panel').hidden=leftTab!=='assets';$('#pages-panel').hidden=leftTab!=='pages';$('#elements-panel').hidden=leftTab!=='elements';$('#layers-panel').hidden=leftTab!=='layers';document.querySelectorAll('[data-left]').forEach(el=>el.classList.toggle('active',el.getAttribute('data-left')===leftTab));}
 const file=target.closest<HTMLElement>('[data-workspace-file]');if(file)openWorkspaceFile(file.dataset.workspaceFile!);
 const page=target.closest<HTMLElement>('[data-page]');if(page)switchPage(page.dataset.page!);
 const asset=target.closest<HTMLElement>('[data-asset]');if(asset)insertAsset(asset.dataset.asset!);
 const el=target.closest<HTMLElement>('[data-element]');if(el)insert(el.dataset.element!);
 const layer=target.closest<HTMLElement>('[data-layer]');if(layer)select(layer.dataset.layer!);
 const dev=target.closest<HTMLElement>('[data-device]');if(dev)setDevice(dev.dataset.device!);
 const lang=target.closest<HTMLElement>('[data-language]');if(lang){flushCode();language=lang.dataset.language as typeof language;renderCode();}
});
document.addEventListener('dragstart',e=>{const el=(e.target as HTMLElement).closest<HTMLElement>('[data-element],[data-layer],[data-asset]');if(!el||!e.dataTransfer)return;e.dataTransfer.setData(el.dataset.asset?'umbra/asset':el.dataset.element?'umbra/element':'umbra/layer',el.dataset.asset||el.dataset.element||el.dataset.layer!);e.dataTransfer.effectAllowed=el.dataset.element||el.dataset.asset?'copy':'move';});
document.addEventListener('dragover',e=>{if((e.target as HTMLElement).closest('[data-layer]'))e.preventDefault();});
document.addEventListener('drop',e=>{const target=(e.target as HTMLElement).closest<HTMLElement>('[data-layer]');if(!target)return;e.preventDefault();const id=e.dataTransfer?.getData('umbra/layer');if(id)moveLayer(id,target.dataset.layer!);});
window.addEventListener('message',e=>{if(e.source!==$<HTMLIFrameElement>('#canvas').contentWindow||e.data?.session!==session)return;const m=e.data;if(!m||typeof m!=='object')return;if(mode==='preview'&&m.type==='navigate'&&typeof m.id==='string'){switchPage(m.id,typeof m.hash==='string'?m.hash:'');return;}if(mode!=='design')return;if(m.type==='select'&&typeof m.id==='string')select(m.id);if(m.type==='drop'){if(m.asset)insertAsset(m.asset,m.id||'');else if(m.element)insert(m.element,m.id||'',Number.isFinite(m.x)&&Number.isFinite(m.y)?{x:m.x,y:m.y}:undefined);else if(m.layer&&m.id)moveLayer(m.layer,m.id);}if(m.type==='position'&&m.id===selected&&Number.isFinite(m.left)&&Number.isFinite(m.top)){if(pendingPosition && pendingPosition.id===m.id){$<HTMLIFrameElement>('#canvas').removeEventListener('load',pendingPosition.request);pendingPosition=null;}mutate(d=>{const el=[...d.querySelectorAll('[data-ugid]')].find(x=>x.getAttribute('data-ugid')===m.id) as HTMLElement|undefined;if(el){el.style.position='absolute';el.style.left=`${Math.round(m.left)}px`;el.style.top=`${Math.round(m.top)}px`;}});}if(m.type==='move'&&m.id===selected&&/^-?\d+px$/.test(m.left)&&/^-?\d+px$/.test(m.top))mutate(d=>{const el=[...d.querySelectorAll('[data-ugid]')].find(x=>x.getAttribute('data-ugid')===m.id) as HTMLElement|undefined;if(el){el.style.position='absolute';el.style.left=m.left;el.style.top=m.top;}});if(m.type==='resize'&&typeof m.id==='string'&&/^\d+px$/.test(m.width)&&/^\d+px$/.test(m.height))mutate(d=>{const el=[...d.querySelectorAll('[data-ugid]')].find(x=>x.getAttribute('data-ugid')===m.id) as HTMLElement|undefined;if(el){el.style.width=m.width;el.style.height=m.height;}});if(m.type==='text'&&typeof m.text==='string')mutate(d=>{const el=d.querySelector(`[data-ugid="${m.id}"]`);if(el&&!el.children.length)el.textContent=m.text;});if(m.type==='key')shortcut(m.key,m.ctrl,m.shift);});
$('#inspector-content').addEventListener('change',e=>{const input=e.target as HTMLInputElement;const prop=input.dataset.property;if(!prop)return;if(prop==='position-mode'){if(input.value==='free'){const frame=$<HTMLIFrameElement>('#canvas'),id=selected;const request=()=>frame.contentWindow?.postMessage({session,type:'position-request',id},'*');if(pendingPosition)frame.removeEventListener('load',pendingPosition.request);pendingPosition={id,request};frame.addEventListener('load',request,{once:true});request();}else mutate(d=>{const el=d.querySelector<HTMLElement>(`[data-ugid="${selected}"]`);if(el){el.style.removeProperty('position');el.style.removeProperty('left');el.style.removeProperty('top');}});return;}if(prop==='page-title'){remember();active().title=input.value;update();return;}if(prop==='page-filename'){try{renamePage(input.value.trim());}catch(error){toast((error as Error).message);renderInspector();}return;}mutate(d=>{const el=d.querySelector<HTMLElement>(`[data-ugid="${selected}"]`);if(!el)return;if(prop.startsWith('style:'))el.style.setProperty(prop.slice(6),input.value);else if(prop==='text')el.textContent=input.value;else el.setAttribute(prop,input.value);});});
$('#inspector-content').addEventListener('change',e=>{
  const input=e.target as HTMLInputElement;
  if(input.dataset.motionSetting){const key=input.dataset.motionSetting;changeMotion(m=>{if(!m)return null;const value=key==='easing'?input.value:Number(input.value);if(key==='easing'){if(!['linear','ease','ease-in','ease-out','ease-in-out'].includes(String(value)))return m;m.easing=String(value);}else if(key==='iterations'){m.iterations=Math.max(0,Math.min(100,Number(value)||0));}else if(key==='duration'){m.duration=Math.max(1,Math.min(60000,Number(value)||1));}else if(key==='delay'){m.delay=Math.max(0,Math.min(60000,Number(value)||0));}return m;});return;}
  if(input.dataset.motionFrame!==undefined){const index=Number(input.dataset.motionFrame),key=input.dataset.motionKey as keyof MotionFrame;changeMotion(m=>{if(!m||!m.frames[index]||!['offset','x','y','scale','rotate','opacity'].includes(key))return m;const n=Number(input.value);if(!Number.isFinite(n))return m;const limits:Record<string,[number,number]>={offset:[0,100],x:[-2000,2000],y:[-2000,2000],scale:[0,10],rotate:[-3600,3600],opacity:[0,1]};m.frames[index][key]=Math.max(limits[key][0],Math.min(limits[key][1],n));if(key==='offset')m.frames.sort((a,b)=>a.offset-b.offset);return m;});}
});
$('#inspector-content').addEventListener('click',e=>{const button=(e.target as HTMLElement).closest<HTMLButtonElement>('[data-motion-action]');if(!button)return;const action=button.dataset.motionAction;if(action==='play'){$<HTMLIFrameElement>('#canvas').contentWindow?.postMessage({session,type:'replay',id:selected},'*');return;}changeMotion(m=>{if(action==='create')return initialMotion();if(action==='delete')return null;if(!m)return null;if(action==='add'&&m.frames.length<30){const sorted=[...m.frames].sort((a,b)=>a.offset-b.offset);let gap=0,mid=50;for(let i=1;i<sorted.length;i++)if(sorted[i].offset-sorted[i-1].offset>gap){gap=sorted[i].offset-sorted[i-1].offset;mid=Math.round((sorted[i].offset+sorted[i-1].offset)/2);}if(gap>1)m.frames.push({...sorted[0],offset:mid});}if(action==='remove'&&m.frames.length>2){const index=Number(button.dataset.motionIndex);if(Number.isInteger(index)&&index>=0&&index<m.frames.length)m.frames.splice(index,1);}return m;});});
$('#project-name').addEventListener('change',()=>{remember();project.name=$<HTMLInputElement>('#project-name').value.trim()||'Untitled website';persist();renderInspector();});
$('#element-search').addEventListener('input',()=>{const value=$<HTMLInputElement>('#element-search').value.toLowerCase();document.querySelectorAll<HTMLElement>('[data-element]').forEach(el=>el.hidden=!el.textContent?.toLowerCase().includes(value));});
function finishImport(result: ReturnType<typeof importWebsite>, summary='') {
  if(!result.project.files)workspace=null;remember();project=result.project;selected='';normalize();update();
  if(result.missing.length){
    const modal=$<HTMLDialogElement>('#modal');modal.onclose=null;modal.returnValue='';
    modal.innerHTML=`<form method="dialog"><span class="modal-symbol">◈</span><h2>Website imported.</h2><p>These local stylesheets or scripts were not found:</p><ul>${result.missing.map(name=>`<li>${esc(name)}</li>`).join('')}</ul><p>Import the site folder to include linked files and assets.${summary?' '+esc(summary):''}</p><button class="primary">Continue editing</button></form>`;
    modal.showModal();
  }else toast(summary||'Imported website files. Undo is available.');
}
function loadFolder(result: {name:string;files:FolderFile[];skipped:number}) {
  flushCode();const imported=importFolder(result.files,project,result.name);
  finishImport(imported,`Imported ${result.files.filter(file=>/\.html?$/i.test(file.name)).length} pages and ${result.files.filter(file=>!/\.html?$/i.test(file.name)).length} assets.${result.skipped?` Skipped ${result.skipped} hidden, dependency, linked or unsupported entries.`:''}`);
}
async function chooseFolder() {
  if(window.umbra?.openWorkspace){const result=await window.umbra.openWorkspace();if(result)await loadWorkspace(result);return;}
  if(window.umbra?.importFolder){const result=await window.umbra.importFolder();if(result)loadFolder(result);}
  else $<HTMLInputElement>('#import-folder').click();
}
$('#import-folder').addEventListener('change',async()=>{
  const input=$<HTMLInputElement>('#import-folder');
  try{
    const selected=[...(input.files||[])];if(!selected.length)return;
    const root=selected[0].webkitRelativePath.split('/')[0];let skipped=0;
    const supported=selected.filter(file=>{const name=file.webkitRelativePath.split('/').slice(1).join('/');const keep=name.split('/').every(part=>!ignoredDirectory(part))&&!!mimeFor(name)&&safePath(name);if(!keep)skipped++;return keep;});
    if(supported.length>1000||supported.reduce((total,file)=>total+file.size,0)>MAX_FOLDER_BYTES)throw new Error('Choose a folder with at most 1,000 supported files and 20 MB of website data.');
    const files=await Promise.all(supported.map(async file=>({name:file.webkitRelativePath.split('/').slice(1).join('/'),mime:mimeFor(file.name),data:encodeBytes(new Uint8Array(await file.arrayBuffer()))})));
    loadFolder({name:root,files,skipped});
  }catch(error){toast(error instanceof Error?error.message:'Could not import this folder.');}
  finally{input.value='';}
});

$('#import-files').addEventListener('change',async()=>{
  const input=$<HTMLInputElement>('#import-files');
  const files=[...(input.files||[])];
  try {
    if(!files.length)return;
    const projects=files.filter(f=>/\.umbra$/i.test(f.name));
    if(projects.length){if(files.length!==1)throw new Error('Import an Umbra project on its own.');if(projects[0].size>64*1024*1024)throw new Error('Project exceeds 64 MB.');await loadProject(await projects[0].text());return;}
    if(files.reduce((size,f)=>size+f.size,0)>10*1024*1024)throw new Error('Choose up to 10 MB of website files.');
    const sourceFiles=files.filter(file=>/\.(?:html?|css|m?js)$/i.test(file.name));
    const assetFiles=files.filter(file=>!sourceFiles.includes(file));
    for(const file of assetFiles)if(!mimeFor(file.name)||!safePath(file.name))throw new Error(`Unsupported asset: ${file.name}`);
    const sources=await Promise.all(sourceFiles.map(async file=>({name:file.name,content:await file.text()})));
    const importedAssets=Object.fromEntries(await Promise.all(assetFiles.map(async file=>[file.name,{mime:mimeFor(file.name),data:encodeBytes(new Uint8Array(await file.arrayBuffer()))}])));
    flushCode();
    const result=project.files?{project:structuredClone(project),missing:[]}:sources.length?importWebsite(sources,project):{project:structuredClone(project),missing:[]};
    if(result.project.files){for(const source of sources){result.project.files[source.name]=source.content;refreshPage(result.project,source.name);}for(const file of assetFiles)if(/\.(?:svg|json|txt|xml)$/i.test(file.name))result.project.files[file.name]=await file.text();}
    if(assetFiles.length)result.project.assets={...(sources.some(file=>/\.html?$/i.test(file.name))&&!project.files?{}:result.project.assets),...importedAssets};
    result.project=parseProject(JSON.stringify(result.project));
    if(!sources.some(file=>/\.html?$/i.test(file.name)))sourceScope='shared';
    finishImport(result);
  }catch(e){toast(e instanceof Error?e.message:'Could not import these files.');}
  finally{input.value='';}
});
$('#open-file').addEventListener('change',async()=>{const file=$<HTMLInputElement>('#open-file').files?.[0];if(file){try{if(file.size>64*1024*1024)throw new Error('Project exceeds 64 MB.');await loadProject(await file.text());}catch(e){toast((e as Error).message);}}$<HTMLInputElement>('#open-file').value='';});
$('#workspace-file-select').addEventListener('change',()=>openWorkspaceFile($<HTMLSelectElement>('#workspace-file-select').value));
$('#source-scope').addEventListener('change',()=>{flushCode();sourceScope=$<HTMLSelectElement>('#source-scope').value as typeof sourceScope;renderCode();});
const source=$<HTMLTextAreaElement>('#source');
source.addEventListener('input',()=>{if(!codeTimer){past.push(snapshot());future=[];}clearTimeout(codeTimer);codeTimer=setTimeout(()=>flushCode(),450);lineNumbers();});
source.addEventListener('scroll',()=>$('#line-numbers').scrollTop=source.scrollTop);
source.addEventListener('click',lineNumbers);source.addEventListener('keyup',lineNumbers);
source.addEventListener('keydown',e=>{if(e.key==='Tab'){e.preventDefault();source.setRangeText('  ',source.selectionStart,source.selectionEnd,'end');source.dispatchEvent(new Event('input'));}});
function shortcut(key:string,ctrl:boolean,shift:boolean) { const k=key.toLowerCase();if(ctrl){if(k==='s')void action('save');else if(k==='o')void action('open');else if(k==='n')void action('new');else if(k==='z')undo(shift);else if(k==='y')undo(true);else if(k==='d')void action('duplicate');}else if(key==='Delete'||key==='Backspace')void action('delete');else if(key==='Escape')select(''); }
document.addEventListener('keydown',e=>{const editing=(e.target as HTMLElement).matches('input,textarea,select,[contenteditable]');const ctrl=e.ctrlKey||e.metaKey;if(ctrl&&['s','o','n'].includes(e.key.toLowerCase())){e.preventDefault();shortcut(e.key,true,e.shiftKey);return;}if(editing)return;if((ctrl&&['z','y','d'].includes(e.key.toLowerCase()))||['Delete','Backspace','Escape'].includes(e.key)){e.preventDefault();shortcut(e.key,ctrl,e.shiftKey);}if(e.key==='/'){e.preventDefault();$<HTMLInputElement>('#element-search').focus();}});
window.addEventListener('beforeunload',e=>{flushCode();if(dirty){e.preventDefault();e.returnValue='';}});
window.umbra?.onPreviewNavigation?.(({path,hash})=>{if(mode!=='preview')return;const page=project.pages.find(page=>page.filename===path);if(!page)return;project.activePageId=page.id;if(project.files)project.activeFile=page.filename;previewHash=hash;selected='';normalize();renderPages();renderLayers();renderInspector();persist();});
new ResizeObserver(updateSize).observe($('#canvas-frame'));
renderPages();renderCanvas();renderLayers();renderInspector();updateHistory();
