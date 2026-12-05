import type { WebsiteFiles } from './document.ts';
const table=Array.from({length:256},(_,n)=>{let crc=n;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);return crc>>>0;});
export function crc32(bytes:Uint8Array):number {let crc=0xffffffff;for(const byte of bytes)crc=(crc>>>8)^table[(crc^byte)&255];return (crc^0xffffffff)>>>0;}
// ZIP's stored method keeps binary assets byte-for-byte intact without dependencies.
export function createZip(files:WebsiteFiles):Uint8Array<ArrayBuffer> {
  const encoder=new TextEncoder(),local:Uint8Array[]=[],central:Uint8Array[]=[];let offset=0;
  for(const [path,value]of Object.entries(files)){
    const name=encoder.encode(path),data=typeof value==='string'?encoder.encode(value):Uint8Array.from(atob(value.data),c=>c.charCodeAt(0)),crc=crc32(data);
    const header=new Uint8Array(30+name.length),view=new DataView(header.buffer);
    view.setUint32(0,0x04034b50,true);view.setUint16(4,20,true);view.setUint16(6,0x800,true);view.setUint16(12,33,true);view.setUint32(14,crc,true);view.setUint32(18,data.length,true);view.setUint32(22,data.length,true);view.setUint16(26,name.length,true);header.set(name,30);
    local.push(header,data);
    const entry=new Uint8Array(46+name.length),v=new DataView(entry.buffer);
    v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);v.setUint16(8,0x800,true);v.setUint16(14,33,true);v.setUint32(16,crc,true);v.setUint32(20,data.length,true);v.setUint32(24,data.length,true);v.setUint16(28,name.length,true);v.setUint32(42,offset,true);entry.set(name,46);central.push(entry);offset+=header.length+data.length;
  }
  const directoryLength=central.reduce((n,entry)=>n+entry.length,0),end=new Uint8Array(22),v=new DataView(end.buffer);
  v.setUint32(0,0x06054b50,true);v.setUint16(8,central.length,true);v.setUint16(10,central.length,true);v.setUint32(12,directoryLength,true);v.setUint32(16,offset,true);
  const result=new Uint8Array(offset+directoryLength+22);let at=0;for(const bytes of [...local,...central,end]){result.set(bytes,at);at+=bytes.length;}return result;
}
