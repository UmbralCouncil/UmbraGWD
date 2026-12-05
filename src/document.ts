export interface Page { id: string; filename: string; title: string; html: string; css: string; js: string }
export interface Project { version: 2; name: string; pages: Page[]; activePageId: string; css: string; js: string }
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
export function validFilename(name: string) { return /^[a-zA-Z0-9][a-zA-Z0-9_-]*\.html?$/i.test(name) && name.length <= 100; }
export function validateFilename(p: Project, name: string, exceptId = '') {
  if (!validFilename(name)) throw new Error('Use a filename like about.html (letters, numbers, hyphens or underscores).');
  if (p.pages.some(page => page.id !== exceptId && page.filename.toLowerCase() === name.toLowerCase())) throw new Error('A page already uses that filename.');
}
export function nextFilename(p: Project, base = 'page') {
  let index = 1;
  while (p.pages.some(page => page.filename.toLowerCase() === `${base}-${index}.html`.toLowerCase())) index++;
  return `${base}-${index}.html`;
}
export function parseProject(raw: string): Project {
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
    return { id: page.id, filename: page.filename, title: page.title, html: page.html, css: page.css, js: page.js };
  });
  return { version: 2, name: p.name, css: p.css, js: p.js, pages, activePageId: ids.has(p.activePageId) ? p.activePageId : pages[0].id };
}
export const starter: Project = parseProject(JSON.stringify(legacyStarter));
export function escapeHTML(s: string) { return s.replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]!)); }
export function cleanHTML(html: string) { return html.replace(/\sdata-ugid="[^"]*"/g, ''); }
export function pageAsset(page: Page, extension: string) { return `${page.filename}.${extension}`; }
export function exportFiles(p: Project): Record<string,string> {
  // Validate filenames before they ever reach a filesystem operation.
  parseProject(JSON.stringify(p));
  const files: Record<string,string> = {};
  for (const page of p.pages) {
    files[page.filename] = `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="UTF-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${escapeHTML(page.title)}</title>\n<link rel="stylesheet" href="styles.css">${page.css ? `\n<link rel="stylesheet" href="${pageAsset(page,'css')}">` : ''}\n<script src="script.js" defer></script>${page.js ? `\n<script src="${pageAsset(page,'js')}" defer></script>` : ''}\n</head>\n<body>\n${cleanHTML(page.html)}\n</body>\n</html>`;
    if (page.css) files[pageAsset(page,'css')] = page.css;
    if (page.js) files[pageAsset(page,'js')] = page.js;
  }
  files['styles.css'] = p.css; files['script.js'] = p.js;
  return files;
}
export function standalone(p: Project, page = currentPage(p)) {
  const css = `${p.css}\n${page.css}`, js = `${p.js}\n;\n${page.js}`;
  return `<!doctype html>\n<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHTML(page.title)}</title><style>${css.replace(/<\/style/gi, '<\\/style')}</style></head><body>${cleanHTML(page.html)}<script>${js.replace(/<\/script/gi, '<\\/script')}</script></body></html>`;
}
