export function safePath(name: string): boolean {
  return typeof name==='string' && name.length>0 && name.length<=240 && !/[\\\x00-\x1f<>:"|?*]/.test(name) && name.split('/').length<=20 && name.split('/').every(part=>part && part!=='.' && part!=='..' && !/[. ]$/.test(part) && !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part));
}
export function resolvePath(url: string, fromFile: string): {path: string; suffix: string} | null {
  if(!url || /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(url))return null;
  try {
    const resolved=new URL(url,`https://umbra.local/${fromFile.split('/').map(encodeURIComponent).join('/')}`);
    const path=decodeURIComponent(resolved.pathname.slice(1));
    return safePath(path)?{path,suffix:resolved.search+resolved.hash}:null;
  }catch{return null;}
}
export function relativePath(fromFile: string, target: string): string {
  const from=fromFile.split('/').slice(0,-1), to=target.split('/');
  while(from.length && to.length && from[0]===to[0]){from.shift();to.shift();}
  return '../'.repeat(from.length)+to.map(encodeURIComponent).join('/');
}
export function checkPathConflicts(names: string[]) {
  const seen=new Set<string>();
  for(const name of names){const lower=name.toLowerCase();if(!safePath(name)||seen.has(lower))throw new Error('Files have invalid or duplicate paths.');seen.add(lower);}
  for(const name of seen){const parts=name.split('/');while(parts.length>1){parts.pop();if(seen.has(parts.join('/')))throw new Error('A file path conflicts with a directory.');}}
}
