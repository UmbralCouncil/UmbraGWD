import {createPage,cleanHTML,currentPage, type Project, type Page, type WebsiteFiles} from './document.ts';
import {decodeText,isText,type FolderFile} from './assets.ts';
import {relativePath,resolvePath} from './paths.ts';
export function readPage(filename:string,source:string):Page {
  const doc=new DOMParser().parseFromString(source,'text/html'),page=createPage(filename,doc.title||filename,doc.body.innerHTML);
  page.css=doc.head.querySelector('style[data-umbra-motion]')?.textContent||'';
  page.bodyAttributes=Object.fromEntries([...doc.body.attributes].map(attr=>[attr.name,attr.value]));
  page.htmlAttributes=Object.fromEntries([...doc.documentElement.attributes].map(attr=>[attr.name,attr.value]));return page;
}
export function workspaceProject(input:{name:string;files:FolderFile[]}):Project {
  const files:Record<string,string>={},assets:NonNullable<Project['assets']>={},pages:Page[]=[];
  for(const file of input.files){if(isText(file.name))files[file.name]=decodeText(file);if(/\.html?$/i.test(file.name))pages.push(readPage(file.name,files[file.name]));else assets[file.name]={mime:file.mime,data:file.data};}
  if(!pages.length){const page=createPage('index.html','Home');pages.push(page);files['index.html']=`<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>Home</title></head><body>${page.html}</body></html>`;}
  const home=pages.find(p=>p.filename==='index.html')||pages[0];
  return {version:2,name:input.name,pages,activePageId:home.id,css:'',js:'',assets,files,activeFile:home.filename};
}
export function workspaceFiles(project:Project):WebsiteFiles {
  const result:WebsiteFiles={};for(const [name,asset]of Object.entries(project.assets||{}))result[name]={encoding:'base64',data:asset.data};
  return {...result,...project.files};
}
export function refreshPage(project:Project,name:string){
  const source=project.files?.[name];if(source===undefined||!/\.html?$/i.test(name))return;
  const page=readPage(name,source),existing=project.pages.find(p=>p.filename===name);
  if(existing)Object.assign(existing,{...page,id:existing.id});else project.pages.push(page);
}
export function syncWorkspacePages(project:Project,mapping:Record<string,string>={}){
  if(!project.files)return;
  const previous={...project.files},next={...previous};
  for(const old of Object.keys(mapping))delete next[old];
  for(const page of project.pages){
    const old=Object.keys(mapping).find(name=>mapping[name]===page.filename)||page.filename;
    const original=previous[old],doc=new DOMParser().parseFromString(original||'<!doctype html><html><head></head><body></body></html>','text/html');
    const body=cleanHTML(page.html),changed=!original||old!==page.filename||body!==doc.body.innerHTML||page.title!==(doc.title||old)||page.css!==(doc.head.querySelector('style[data-umbra-motion]')?.textContent||'')||JSON.stringify(page.bodyAttributes||{})!==JSON.stringify(Object.fromEntries([...doc.body.attributes].map(a=>[a.name,a.value])));
    if(changed){
      for(const el of doc.head.querySelectorAll('[href],[src]'))for(const attr of ['href','src']){const value=el.getAttribute(attr);if(!value)continue;const ref=resolvePath(value,old);if(ref&&(old!==page.filename||mapping[ref.path]))el.setAttribute(attr,relativePath(page.filename,mapping[ref.path]||ref.path)+ref.suffix);}
      doc.body.innerHTML=body;
      let motionStyle=doc.head.querySelector<HTMLStyleElement>('style[data-umbra-motion]');
      if(page.css){if(!motionStyle){motionStyle=doc.createElement('style');motionStyle.setAttribute('data-umbra-motion','');doc.head.append(motionStyle);}motionStyle.textContent=page.css;}
      else motionStyle?.remove();
      if(page.title!==(doc.title||old))doc.title=page.title;
      for(const attr of [...doc.body.attributes])doc.body.removeAttribute(attr.name);for(const [key,value]of Object.entries(page.bodyAttributes||{}))doc.body.setAttribute(key,value);
      next[page.filename]=(original?.trimStart().toLowerCase().startsWith('<!doctype')||!original?'<!doctype html>\n':'')+doc.documentElement.outerHTML;
    }else next[page.filename]=original;
  }
  for(const name of Object.keys(next))if(/\.html?$/i.test(name)&&!project.pages.some(page=>page.filename===name))delete next[name];
  project.files=next;
  if(project.activeFile&&!Object.hasOwn(next,project.activeFile)&&!project.assets?.[project.activeFile])project.activeFile=currentPage(project).filename;
  if(project.activeFile&&mapping[project.activeFile])project.activeFile=mapping[project.activeFile];
}
export function currentFile(project:Project){return project.activeFile||currentPage(project).filename;}
