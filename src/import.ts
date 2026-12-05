import { type Project } from './document';
export interface ImportFile { name: string; content: string }
export interface ImportResult { project: Project; missing: string[] }
const basename = (name: string) => name.replaceAll('\\', '/').split('/').at(-1)!;
const extension = (name: string) => name.split('.').at(-1)?.toLowerCase();

// Only files explicitly selected by the user are read. Relative assets are not fetched.
export function importWebsite(files: ImportFile[], current: Project): ImportResult {
  if (!files.length) throw new Error('Choose an HTML, CSS or JavaScript file.');
  const names = new Set<string>();
  for (const file of files) {
    if (!['html', 'htm', 'css', 'js'].includes(extension(file.name)!)) throw new Error(`Unsupported file: ${file.name}`);
    if (names.has(basename(file.name))) throw new Error('Choose files with unique filenames.');
    names.add(basename(file.name));
  }
  const pages = files.filter(f => ['html', 'htm'].includes(extension(f.name)!));
  if (pages.length > 1) throw new Error('Import one HTML page at a time.');
  const cssFiles = files.filter(f => extension(f.name) === 'css');
  const jsFiles = files.filter(f => extension(f.name) === 'js');
  if (!pages.length) return { project: { ...current,
    css: cssFiles.length ? cssFiles.map(f => f.content).join('\n\n') : current.css,
    js: jsFiles.length ? jsFiles.map(f => f.content).join('\n;\n') : current.js
  }, missing: [] };

  const page = pages[0];
  const doc = new DOMParser().parseFromString(page.content, 'text/html');
  const used = new Set<ImportFile>(), missing: string[] = [], css: string[] = [], js: string[] = [];
  const findLocal = (url: string, candidates: ImportFile[]) => {
    let decoded = url.split(/[?#]/)[0];
    try { decoded = decodeURIComponent(decoded); } catch { /* Keep literal filenames. */ }
    return candidates.find(f => basename(f.name) === basename(decoded));
  };
  for (const el of [...doc.querySelectorAll('style,link[rel~="stylesheet"],script')]) {
    const script = el.tagName === 'SCRIPT';
    const url = el.getAttribute(script ? 'src' : 'href');
    const kind = script ? el.getAttribute('type')?.trim().toLowerCase() : '';
    const classic = !kind || ['text/javascript', 'application/javascript'].includes(kind);
    if (script && !classic) {
      // Preserve modules and structured data as authored, including their type.
      if (url && !/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(url)) {
        const file = findLocal(url, jsFiles);
        if (file) { el.removeAttribute('src'); el.textContent = file.content; used.add(file); }
        else missing.push(url);
      }
      if (el.parentElement === doc.head) doc.body.append(el);
      continue;
    }
    let content = el.textContent || '';
    if (url) {
      // Keep remote resources as elements; do not download them during import.
      if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(url)) { if (el.parentElement === doc.head) doc.body.append(el); continue; }
      const file = findLocal(url, script ? jsFiles : cssFiles);
      if (file) { content = file.content; used.add(file); }
      else { missing.push(url); el.remove(); continue; }
    }
    if (script) js.push(content);
    else {
      const media = el.getAttribute('media');
      css.push(media && media !== 'all' ? `@media ${media} {\n${content}\n}` : content);
    }
    el.remove();
  }
  for (const f of cssFiles) if (!used.has(f)) css.push(f.content);
  for (const f of jsFiles) if (!used.has(f)) js.push(f.content);
  // Base URLs belong to the original site, not the editor's isolated document.
  doc.querySelectorAll('base').forEach(el => el.remove());
  return { project: { version: 1, name: doc.title.trim() || page.name.replace(/\.html?$/i, ''), html: doc.body.innerHTML, css: css.join('\n\n'), js: js.join('\n;\n') }, missing: [...new Set(missing)] };
}
