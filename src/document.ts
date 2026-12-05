import { safePath, checkPathConflicts, relativePath } from './paths.ts';
import { mimeFor, embedCSS, embedHTML, type Assets } from './assets.ts';
export interface Page { id: string; filename: string; title: string; html: string; css: string; js: string; bodyAttributes?: Record<string,string>; htmlAttributes?: Record<string,string> }
export interface Project { version: 2; name: string; pages: Page[]; activePageId: string; css: string; js: string; assets?: Assets; files?: Record<string,string>; activeFile?: string }
const legacyStarter = {
  version: 1, name: 'Untitled website',
  html: `<nav class="site-nav">
  <a class="wordmark" href="#">◈ forma<span>®</span></a>
  <div class="nav-links"><a href="#work">Our approach</a><a href="#work">Selected work ↗</a></div>
  <a class="nav-cta" href="mailto:hello@example.com">Let's talk ↗</a>
</nav>
<main>
  <section class="hero">
    <div class="eyebrow"><span class="live-dot"></span> INDEPENDENT DESIGN STUDIO</div>
    <h1>Good things<br>take <em>shape.</em></h1>
    <p>We turn bold ideas into thoughtful digital experiences.<br>A little strategy. A lot of soul.</p>
    <a class="cta" href="#work">Explore our work <span>↗</span></a>
    <div class="orbit" aria-hidden="true"><div class="orb"></div><span class="orbit-label">IDEAS INTO IMPACT</span><span class="orbit-star">✳</span></div>
    <div class="hero-footer"><span>DESIGNED TO MAKE A DIFFERENCE</span><span>SCROLL TO DISCOVER ↓</span></div>
  </section>
  <section class="work" id="work"><div><span class="eyebrow">01 / SELECTED WORK</span><h2>A fresh perspective.</h2></div><p>Thoughtful by nature.<br>Distinctive by design.</p></section>
</main>`,
  css: `@import url('');
* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body { margin: 0; background: #f1f0eb; color: #25271f; font-family: Arial, Helvetica, sans-serif; }
a { color: inherit; text-decoration: none; }
.site-nav { height: 88px; display: flex; align-items: center; justify-content: space-between; padding: 0 6%; border-bottom: 1px solid #d9d9d1; }
.wordmark { font-size: 29px; font-weight: 800; letter-spacing: -1.5px; }
.wordmark span { font-size: 12px; vertical-align: top; margin-left: 3px; }
.nav-links { display: flex; gap: 30px; font-size: 12px; }
.nav-cta { padding: 12px 19px; border: 1px solid #777a69; border-radius: 30px; font-size: 12px; }
.hero { padding: 58px 6% 0; position: relative; overflow: hidden; }
.eyebrow { font-size: 10px; letter-spacing: 1.6px; font-weight: 600; }
.live-dot { display: inline-block; width: 6px; height: 6px; border-radius: 50%; background: #70804c; margin-right: 8px; }
h1 { font-size: clamp(52px, 7.8vw, 105px); line-height: 1.02; letter-spacing: -6px; font-weight: 500; margin: 33px 0 25px; position: relative; z-index: 1; }
h1 em { font-family: Georgia, serif; font-weight: normal; color: #76844c; }
.hero > p { font-size: 13px; color: #77796d; line-height: 1.8; position: relative; z-index: 1; }
.cta { margin-top: 20px; display: inline-flex; align-items: center; gap: 35px; background: #292e22; color: #fff; border-radius: 30px; padding: 15px 22px; font-size: 12px; position: relative; z-index: 1; }
.cta span { font-size: 18px; }
.orbit { position: absolute; width: 330px; height: 330px; right: 5%; top: 92px; border: 1px solid #c9cebb; border-radius: 50%; transform: rotate(-24deg); }
.orbit:before { content: ''; position: absolute; inset: 35px -20px; border: 1px solid #c4cbb2; border-radius: 50%; transform: rotate(70deg); }
.orb { position: absolute; inset: 37px; border-radius: 50%; background: radial-gradient(circle at 30% 25%, #dce6b6 0%, #bacb8f 28%, #849b5c 58%, #465f38 85%); box-shadow: inset -18px -12px 30px #34492f55, 15px 28px 45px #475d3220; }
.orbit-label { position: absolute; bottom: -25px; left: 85px; font-size: 8px; letter-spacing: 3px; }
.orbit-star { position: absolute; top: 2px; right: 26px; font-size: 45px; color: #7d8a56; }
.hero-footer { margin-top: 65px; padding: 22px 0; display: flex; justify-content: space-between; border-bottom: 1px solid #d9d9d1; font-size: 8px; letter-spacing: 1.3px; color: #828577; }
.work { padding: 35px 6%; display: flex; align-items: center; justify-content: space-between; }
.work h2 { font-size: 27px; font-weight: 400; letter-spacing: -1px; }
.work p { font-size: 12px; line-height: 1.8; color: #77796d; }
@media (max-width: 650px) { .nav-links { display: none; } .site-nav { height: 70px; } h1 { letter-spacing: -3px; } .hero { padding-top: 35px; } .orbit { width: 230px; height: 230px; opacity: .3; right: -80px; top: 100px; } .hero-footer { gap: 20px; margin-top: 45px; } }
`.replace("@import url('');\n", ''),
  js: `// Your website's JavaScript. Runs in Preview and in exported files.\nconsole.log('Made with Umbra GWD');\n`
};
export function createPage(filename: string, title = 'New page', html = '<main style="padding:48px"><h1>Your next big idea.</h1><p>Make this page yours.</p></main>'): Page {
  return { id: crypto.randomUUID(), filename, title, html, css: '', js: '' };
}
export function currentPage(p: Project): Page { return p.pages.find(page => page.id === p.activePageId) || p.pages[0]; }
export function validFilename(name: string) { return safePath(name) && !/[#%]/.test(name) && /\.html?$/i.test(name); }
export function validateFilename(p: Project, name: string, exceptId = '') {
  if (!validFilename(name)) throw new Error('Use a relative HTML path like about.html or docs/about.html.');
  checkPathConflicts([...p.pages.filter(page=>page.id!==exceptId).map(page=>page.filename),...Object.keys(p.assets||{}),name]);
}
export function nextFilename(p: Project, base = 'page') {
  let index = 1;
  while (p.pages.some(page => page.filename.toLowerCase() === `${base}-${index}.html`.toLowerCase())) index++;
  return `${base}-${index}.html`;
}
export function parseProject(raw: string): Project {
  if(raw.length>64*1024*1024)throw new Error('Project exceeds 64 MB.');
  const p = JSON.parse(raw);
  const strings = (obj: Record<string, unknown>, keys: string[]) => obj && keys.every(k => typeof obj[k] === 'string');
  if (p?.version === 1 && strings(p, ['name', 'html', 'css', 'js'])) {
    const page = createPage('index.html', p.name, p.html);
    return { version: 2, name: p.name, pages: [page], activePageId: page.id, css: p.css, js: p.js };
  }
  if (p?.version !== 2 || !strings(p, ['name', 'css', 'js', 'activePageId']) || !Array.isArray(p.pages) || !p.pages.length || p.pages.length > 100) throw new Error('This is not a valid Umbra project (1–100 pages).');
  const names = new Set(), ids = new Set();
  const pages: Page[] = p.pages.map((page: Page) => {
    if (!strings(page as unknown as Record<string, unknown>, ['id','filename','title','html','css','js']) || !page.id || !validFilename(page.filename) || names.has(page.filename.toLowerCase()) || ids.has(page.id)) throw new Error('Project has invalid or duplicate pages.');
    names.add(page.filename.toLowerCase()); ids.add(page.id);
    const metadata: Pick<Page,'bodyAttributes'|'htmlAttributes'> = {};
    for(const key of ['bodyAttributes','htmlAttributes'] as const)if(page[key]!==undefined){
      const attrs=page[key];if(!attrs||typeof attrs!=='object'||Array.isArray(attrs)||Object.keys(attrs).length>100||Object.entries(attrs).some(([name,value])=>!/^[:a-zA-Z_][:a-zA-Z0-9_.-]*$/.test(name)||typeof value!=='string'))throw new Error('Page attributes are invalid.');
      metadata[key]={...attrs};
    }
    return { id: page.id, filename: page.filename, title: page.title, html: page.html, css: page.css, js: page.js, ...metadata };
  });
  let assets: Assets | undefined;
  if(p.assets!==undefined){
    if(!p.assets||typeof p.assets!=='object'||Array.isArray(p.assets)||Object.keys(p.assets).length>1000)throw new Error('Project has invalid assets.');
    assets={};let bytes=0;
    for(const [name,rawAsset] of Object.entries(p.assets)){
      const asset=rawAsset as {mime:string;data:string};
      if(!safePath(name)||!asset||typeof asset.data!=='string'||!mimeFor(name)||asset.mime!==mimeFor(name)||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(asset.data))throw new Error('Project has invalid assets.');
      bytes+=asset.data.length*3/4;if(bytes>20*1024*1024)throw new Error('Project assets exceed 20 MB.');
      assets[name]={mime:asset.mime,data:asset.data};
    }
  }
  let files:Record<string,string>|undefined;
  if(p.files!==undefined){
    if(!p.files||typeof p.files!=='object'||Array.isArray(p.files)||Object.keys(p.files).length>1000||Object.entries(p.files).some(([name,value])=>!safePath(name)||typeof value!=='string'))throw new Error('Workspace file contents are invalid.');
    files={...p.files};checkPathConflicts(Object.keys(files!));
  }
  checkPathConflicts([...pages.map(page=>page.filename),...Object.keys(assets||{})]);
  return { version: 2, name: p.name, css: p.css, js: p.js, pages, activePageId: ids.has(p.activePageId) ? p.activePageId : pages[0].id, ...(assets?{assets}:{}),...(files?{files,activeFile:typeof p.activeFile==='string'?p.activeFile:pages[0].filename}:{}) };
}
export const starter: Project = parseProject(JSON.stringify(legacyStarter));
export function escapeHTML(s: string) { return s.replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]!)); }
export function attributes(values: Record<string,string> = {}, design = false):string { return Object.entries(values).filter(([name])=>!design||!/^on/i.test(name)).map(([name,value])=>` ${name}="${escapeHTML(value)}"`).join(''); }
export function cleanHTML(html: string) { return html.replace(/\sdata-ugid="[^"]*"/g, ''); }
function availablePath(p: Project, name: string): boolean { const names=[...p.pages.map(page=>page.filename),...Object.keys(p.assets||{})].map(path=>path.toLowerCase());const lower=name.toLowerCase();return !names.some(path=>path===lower||path.startsWith(lower+'/')||lower.startsWith(path+'/')); }
export function sharedAsset(p: Project, extension: string) { let name=extension==='css'?'styles.css':'script.js',i=0;while(!availablePath(p,name))name=`umbra-shared-${++i}.${extension}`;return name; }
export function pageAsset(page: Page, extension: string, p?: Project) { let name=`${page.filename}.${extension}`,i=0;while(p&&!availablePath(p,name))name=`${page.filename}.umbra-${++i}.${extension}`;return name; }
export type ExportValue = string | { encoding:'base64'; data:string };
export type WebsiteFiles = Record<string,ExportValue>;
export function exportFiles(p: Project): WebsiteFiles {
  // Validate filenames before they ever reach a filesystem operation.
  parseProject(JSON.stringify(p));
  const files: WebsiteFiles = {};
  if(p.files){for(const [name,asset]of Object.entries(p.assets||{}))files[name]={encoding:'base64',data:asset.data};Object.assign(files,p.files);checkPathConflicts(Object.keys(files!));return files;}
  for(const [name,asset] of Object.entries(p.assets||{}))files[name]={encoding:'base64',data:asset.data};
  const sharedCSS=sharedAsset(p,'css'),sharedJS=sharedAsset(p,'js');
  for (const page of p.pages) {
    files[page.filename] = `<!doctype html>\n<html${attributes({lang:'en',...page.htmlAttributes})}>\n<head>\n<meta charset="UTF-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${escapeHTML(page.title)}</title>\n<link rel="stylesheet" href="${relativePath(page.filename,sharedCSS)}">${page.css ? `\n<link rel="stylesheet" href="${relativePath(page.filename,pageAsset(page,'css',p))}">` : ''}\n<script src="${relativePath(page.filename,sharedJS)}" defer></script>${page.js ? `\n<script src="${relativePath(page.filename,pageAsset(page,'js',p))}" defer></script>` : ''}\n</head>\n<body${attributes(page.bodyAttributes)}>\n${cleanHTML(page.html)}\n</body>\n</html>`;
    if (page.css) files[pageAsset(page,'css',p)] = page.css;
    if (page.js) files[pageAsset(page,'js',p)] = page.js;
  }
  files[sharedCSS] = p.css; files[sharedJS] = p.js;
  checkPathConflicts(Object.keys(files!));
  return files;
}
export function standalone(p: Project, page = currentPage(p)) {
  const css = `${embedCSS(p.css,sharedAsset(p,'css'),p.assets||{})}\n${embedCSS(page.css,page.filename,p.assets||{})}`, js = `${p.js}\n;\n${page.js}`;
  return `<!doctype html>\n<html${attributes({lang:'en',...page.htmlAttributes})}><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHTML(page.title)}</title><style>${css.replace(/<\/style/gi, '<\\/style')}</style></head><body${attributes(page.bodyAttributes?{...page.bodyAttributes,...(page.bodyAttributes.style?{style:embedCSS(page.bodyAttributes.style,page.filename,p.assets||{})}:{})}:{})}>${embedHTML(cleanHTML(page.html),page.filename,p.assets)}<script>${js.replace(/<\/script/gi, '<\\/script')}</script></body></html>`;
}
