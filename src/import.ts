import { createPage, validFilename, parseProject, type Project } from './document.ts';
import { resolvePath } from './paths.ts';
import { rebaseCSS, decodeText, type Assets, type FolderFile } from './assets.ts';
export interface ImportFile { name: string; content: string }
export interface ImportResult { project: Project; missing: string[] }
const basename = (name: string) => name.replaceAll('\\', '/').split('/').at(-1)!;
const extension = (name: string) => name.split('.').at(-1)?.toLowerCase();
const remote = (url: string) => /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(url);
const classic = (el: Element) => { const type=(el.getAttribute('type')||'').trim().toLowerCase();return !type || ['text/javascript','application/javascript'].includes(type); };
const findLocal = (url: string, candidates: ImportFile[], fromFile: string, folder: boolean) => {
  const resolved=resolvePath(url,fromFile);
  const exact=resolved&&candidates.find(file=>file.name===resolved.path);
  if(exact||folder)return exact||undefined;
  let decoded = url.split(/[?#]/)[0];
  try { decoded = decodeURIComponent(decoded); } catch { /* Keep literal filenames. */ }
  return candidates.find(f => basename(f.name) === basename(decoded));
};

// Only explicitly selected files are read; relative assets are not fetched.
export function importWebsite(files: ImportFile[], current: Project, options: {folder?: boolean; assets?: Assets; name?: string} = {}): ImportResult {
  if (!files.length) throw new Error('Choose HTML, CSS or JavaScript files.');
  const names = new Set<string>();
  for (const file of files) {
    if (!['html', 'htm', 'css', 'js', 'mjs'].includes(extension(file.name)!)) throw new Error(`Unsupported file: ${file.name}`);
    const name=file.name.toLowerCase();
    if (names.has(name)) throw new Error('Choose files with unique filenames.');
    names.add(name);
  }
  const htmlFiles = files.filter(f => ['html', 'htm'].includes(extension(f.name)!));
  if (htmlFiles.length > 100) throw new Error('A project can contain up to 100 pages.');
  if (htmlFiles.some(f=>!validFilename(f.name))) throw new Error('HTML paths must be relative website paths, such as docs/about.html.');
  const cssFiles = files.filter(f => extension(f.name) === 'css');
  const jsFiles = files.filter(f => ['js','mjs'].includes(extension(f.name)!));
  if (!htmlFiles.length) return { project: { ...current,
    css: cssFiles.length ? cssFiles.map(f => f.content).join('\n\n') : current.css,
    js: jsFiles.length ? jsFiles.map(f => f.content).join('\n;\n') : current.js
  }, missing: [] };

  const documents=htmlFiles.map(file=>({file,doc:new DOMParser().parseFromString(file.content,'text/html')}));
  const usage=new Map<ImportFile,Set<Document>>(), scoped=new Set<ImportFile>();
  for(const {doc,file:pageFile} of documents)for(const el of doc.querySelectorAll('link[rel~="stylesheet"],script[src]')){
    const script=el.tagName==='SCRIPT',url=el.getAttribute(script?'src':'href')||'';
    if(remote(url))continue;
    const file=findLocal(url,script?jsFiles:cssFiles,pageFile.name,!!options.folder);if(!file)continue;
    if((script&&!classic(el))||el.getAttribute('media')){scoped.add(file);continue;}
    const users=usage.get(file)||new Set<Document>();users.add(doc);usage.set(file,users);
  }
  const shared=new Set([...cssFiles,...jsFiles].filter(f=>!scoped.has(f)&&(usage.get(f)?.size||0)>1));
  const used=new Set<ImportFile>(), missing:string[]=[];
  let projectChars=Object.values(options.assets||{}).reduce((total,asset)=>total+asset.data.length,0);
  const pages=documents.map(({file,doc})=>{
    const css:string[]=[],js:string[]=[];
    for(const el of [...doc.querySelectorAll('style,link[rel~="stylesheet"],script')]){
      const script=el.tagName==='SCRIPT', url=el.getAttribute(script?'src':'href');
      if(script&&!classic(el)){
        if(url&&!remote(url)){const source=findLocal(url,jsFiles,file.name,!!options.folder);if(source){if(!options.folder){el.removeAttribute('src');el.textContent=source.content;}used.add(source);}else missing.push(url);}
        if(el.parentElement===doc.head)doc.body.append(el);
        continue;
      }
      let content=el.textContent||'';
      if(url){
        if(remote(url)){if(el.parentElement===doc.head)doc.body.append(el);continue;}
        const source=findLocal(url,script?jsFiles:cssFiles,file.name,!!options.folder);
        if(!source){missing.push(url);el.remove();continue;}
        used.add(source);
        if(shared.has(source)){el.remove();continue;}
        content=script?source.content:rebaseCSS(source.content,source.name,file.name);
      }
      if(script)js.push(content);
      else{const media=el.getAttribute('media');css.push(media&&media!=='all'?`@media ${media} {\n${content}\n}`:content);}
      el.remove();
    }
    doc.querySelectorAll('base').forEach(el=>el.remove());
    const page=createPage(file.name,doc.title.trim()||file.name.replace(/\.html?$/i,''),doc.body.innerHTML);
    page.css=css.join('\n\n');page.js=js.join('\n;\n');page.bodyAttributes=Object.fromEntries([...doc.body.attributes].map(attr=>[attr.name,attr.value]));page.htmlAttributes=Object.fromEntries([...doc.documentElement.attributes].map(attr=>[attr.name,attr.value]));projectChars+=page.html.length+page.css.length+page.js.length;if(projectChars>60*1024*1024)throw new Error('Expanded project exceeds 64 MB. Choose a smaller website folder.');return page;
  });
  const home=pages.find(p=>p.filename==='index.html')||pages[0];
  return {project:{version:2,name:options.name||home.title,pages,activePageId:home.id,
    css:cssFiles.filter(f=>shared.has(f)||(!options.folder&&!used.has(f))).map(f=>rebaseCSS(f.content,f.name,'styles.css')).join('\n\n'),
    js:jsFiles.filter(f=>shared.has(f)||(!options.folder&&!used.has(f))).map(f=>f.content).join('\n;\n'),...(options.assets?{assets:options.assets}:{})},missing:[...new Set(missing)]};
}

export function importFolder(files: FolderFile[], current: Project, name: string): ImportResult {
  const sources: ImportFile[] = [], assets: Assets = {};
  for(const file of files){
    if(/\.(?:html?|css|m?js)$/i.test(file.name))sources.push({name:file.name,content:decodeText(file)});
    if(!/\.html?$/i.test(file.name))assets[file.name]={mime:file.mime,data:file.data};
  }
  if(!files.length)throw new Error('No supported website files found in this folder.');
  if(!sources.some(file=>/\.html?$/i.test(file.name)))return {project:parseProject(JSON.stringify({...current,assets:{...current.assets,...assets}})),missing:[]};
  const result=importWebsite(sources,current,{folder:true,assets,name});
  // Validate the complete portable project before replacing the current document.
  result.project=parseProject(JSON.stringify(result.project));
  return result;
}
