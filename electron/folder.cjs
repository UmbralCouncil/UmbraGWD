const fs = require('node:fs/promises');
const path = require('node:path');
const types = require('../shared/file-types.json');
const MAX_BYTES = 20 * 1024 * 1024;
const safePath = name => typeof name === 'string' && name.length > 0 && name.length <= 240 && !/[\\\x00-\x1f<>:"|?*]/.test(name) && name.split('/').length <= 20 && name.split('/').every(part => part && part !== '.' && part !== '..' && !/[. ]$/.test(part) && !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part));
const ignored = name => name.startsWith('.') || ['node_modules', '__pycache__'].includes(name);
async function readFolder(root) {
  const files = []; let bytes = 0, entries = 0, skipped = 0;
  async function walk(folder, relative = '', depth = 0) {
    if (depth > 20) throw new Error('Folder nesting exceeds 20 levels.');
    const children = await fs.readdir(folder, { withFileTypes: true });
    children.sort((a,b) => a.name.localeCompare(b.name));
    for (const child of children) {
      if (++entries > 10000) throw new Error('Folder contains too many entries. Choose a smaller website folder.');
      if (ignored(child.name) || child.isSymbolicLink()) { skipped++; continue; }
      const name = relative ? `${relative}/${child.name}` : child.name;
      if (!safePath(name)) { skipped++; continue; }
      const full = path.join(folder, child.name);
      if (child.isDirectory()) await walk(full, name, depth + 1);
      else if (child.isFile()) {
        const ext = child.name.split('.').at(-1).toLowerCase();
        const mime = Object.hasOwn(types,ext) ? types[ext] : '';
        if (!mime) { skipped++; continue; }
        const stat = await fs.lstat(full);
        if (!stat.isFile() || stat.isSymbolicLink()) { skipped++; continue; }
        bytes += stat.size;
        if (bytes > MAX_BYTES || files.length >= 1000) throw new Error('Choose a folder with at most 1,000 supported files and 20 MB of website data.');
        // Recheck size after reading in case a file changed during traversal.
        const data = await fs.readFile(full);
        bytes += data.length - stat.size;
        if (bytes > MAX_BYTES) throw new Error('Website data exceeds 20 MB.');
        files.push({ name, mime, data: data.toString('base64') });
      }
    }
  }
  await walk(root);
  return { name: path.basename(root), files, skipped };
}
function prepareExport(files) {
  if (!files || typeof files !== 'object' || Array.isArray(files)) throw new Error('Invalid export.');
  const names = Object.keys(files);
  if (names.length < 1 || names.length > 1402 || !names.some(name => /\.html?$/i.test(name))) throw new Error('Invalid export.');
  const seen = new Set(); let bytes = 0;
  const output = names.map(name => {
    const key = name.toLowerCase(), ext = name.split('.').at(-1).toLowerCase(), value = files[name];
    if (!safePath(name) || !Object.hasOwn(types,ext) || seen.has(key)) throw new Error('Invalid export path.');
    seen.add(key);
    let data;
    if (typeof value === 'string') data = Buffer.from(value, 'utf8');
    else if (value && value.encoding === 'base64' && typeof value.data === 'string' && /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value.data)) data = Buffer.from(value.data, 'base64');
    else throw new Error('Invalid export content.');
    bytes += data.length; if (bytes > 40 * 1024 * 1024) throw new Error('Export exceeds 40 MB.');
    return { name, data };
  });
  for (const name of seen) { const parts = name.split('/'); while (parts.length > 1) { parts.pop(); if (seen.has(parts.join('/'))) throw new Error('File and directory paths conflict.'); } }
  return output;
}
async function ensureExportPath(root, name, create = false) {
  if (!safePath(name)) throw new Error('Invalid export path.');
  const parts = name.split('/'); let current = root;
  for (let i = 0; i < parts.length; i++) {
    current = path.join(current, parts[i]);
    let stat;
    try { stat = await fs.lstat(current); } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      if (create && i < parts.length - 1) await fs.mkdir(current);
      continue;
    }
    if (stat.isSymbolicLink() || (i < parts.length - 1 ? !stat.isDirectory() : !stat.isFile())) throw new Error(`Cannot export through a link or incompatible path: ${name}`);
  }
  return current;
}
module.exports = { readFolder, prepareExport, ensureExportPath, safePath };
