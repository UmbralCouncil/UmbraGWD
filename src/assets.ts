import types from '../shared/file-types.json' with { type: 'json' };
import { resolvePath, relativePath } from './paths.ts';
export interface Asset { mime: string; data: string }
export type Assets = Record<string,Asset>;
export interface FolderFile extends Asset { name: string }
export const MAX_FOLDER_BYTES=20*1024*1024;
export const ignoredDirectory=(name:string)=>name.startsWith('.')||['node_modules','__pycache__'].includes(name);
export const mimeFor=(name:string)=>{const extension=name.split('.').at(-1)!.toLowerCase();return Object.hasOwn(types,extension)?(types as Record<string,string>)[extension]:'';};
export const isText=(name:string)=>/\.(?:html?|css|m?js|json|map|txt|xml|svg)$/i.test(name);
export function encodeBytes(bytes:Uint8Array):string { let binary='';for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(binary); }
export function decodeText(asset:Asset):string { return new TextDecoder('utf-8',{ignoreBOM:true}).decode(Uint8Array.from(atob(asset.data),c=>c.charCodeAt(0))); }
export function dataURL(asset:Asset):string { return `data:${asset.mime};base64,${asset.data}`; }
export function rebaseCSS(css:string,fromFile:string,toFile:string):string {
  const rebase=(url:string)=>{const ref=resolvePath(url.trim(),fromFile);return ref?relativePath(toFile,ref.path)+ref.suffix:url;};
  return css.replace(/url\(\s*(['"]?)(.*?)\1\s*\)/gi,(_match,quote,url)=>`url(${quote||'"'}${rebase(url)}${quote||'"'})`).replace(/(@import\s+)(['"])(.*?)\2/gi,(_m,start,q,url)=>`${start}${q}${rebase(url)}${q}`);
}
export function assetURL(url:string,fromFile:string,assets:Assets,visiting=new Set<string>()):string {
  const ref=resolvePath(url,fromFile),asset=ref&&Object.hasOwn(assets,ref.path)&&assets[ref.path];if(!ref||!asset)return url;
  let value=asset;
  if(asset.mime==='text/css'&&!visiting.has(ref.path)){
    const next=new Set(visiting);next.add(ref.path);
    value={mime:'text/css',data:encodeBytes(new TextEncoder().encode(embedCSS(decodeText(asset),ref.path,assets,next)))};
  }
  // Fragments select symbols/views inside SVG resources; query parameters are unnecessary for embedded bytes.
  return dataURL(value)+(ref.suffix.includes('#')?ref.suffix.slice(ref.suffix.indexOf('#')):'');
}
export function embedCSS(css:string,fromFile:string,assets:Assets,visiting=new Set<string>()):string {
  return css.replace(/url\(\s*(['"]?)(.*?)\1\s*\)/gi,(_m,q,url)=>`url("${assetURL(url.trim(),fromFile,assets,visiting)}")`).replace(/(@import\s+)(['"])(.*?)\2/gi,(_m,start,q,url)=>`${start}${q}${assetURL(url,fromFile,assets,visiting)}${q}`);
}
export function embedHTML(html:string,fromFile:string,assets?:Assets):string {
  if(!assets||!Object.keys(assets).length)return html;
  const doc=new DOMParser().parseFromString(html,'text/html');
  for(const el of doc.body.querySelectorAll('*')){
    for(const attr of ['src','poster','href','xlink:href','data']){
      const value=el.getAttribute(attr);if(!value)continue;
      // Page anchors stay as paths so the Preview bridge can switch editor pages.
      if(el.tagName==='A'&&attr==='href'&&!resolvePath(value,fromFile))continue;
      el.setAttribute(attr,assetURL(value,fromFile,assets));
    }
    const srcset=el.getAttribute('srcset');if(srcset)el.setAttribute('srcset',srcset.replace(/(^|,)(\s*)([^,\s]+)([^,]*)/g,(_m,comma,space,url,descriptor)=>`${comma}${space}${assetURL(url,fromFile,assets)}${descriptor}`));
    const style=el.getAttribute('style');if(style)el.setAttribute('style',embedCSS(style,fromFile,assets));
    if(el.tagName==='STYLE')el.textContent=embedCSS(el.textContent||'',fromFile,assets);
  }
  return doc.body.innerHTML;
}
