const fs=require('node:fs/promises');
const http=require('node:http');
const path=require('node:path');
const crypto=require('node:crypto');
const types=require('../shared/file-types.json');
const {readFolder,prepareExport,ensureExportPath,safePath}=require('./folder.cjs');
const hash=data=>crypto.createHash('sha256').update(data).digest('hex');
function decode(value){return typeof value==='string'?Buffer.from(value,'utf8'):Buffer.from(value.data,'base64');}
class Workspace {
  constructor(){this.root=null;this.id=null;this.baseline=new Map();this.overlay=new Map();this.deleted=new Set();this.host=crypto.randomBytes(18).toString('hex')+'.localhost';}
  async open(root){
    root=await fs.realpath(root);const result=await readFolder(root);
    this.root=root;this.id=crypto.randomUUID();this.baseline=new Map(result.files.map(file=>[file.name,hash(Buffer.from(file.data,'base64'))]));this.overlay.clear();this.deleted.clear();
    return {...result,root,id:this.id};
  }
  async start(){
    if(this.server)return this.origin;
    this.server=http.createServer((req,res)=>{void this.respond(req,res);});
    await new Promise((resolve,reject)=>{this.server.once('error',reject);this.server.listen(0,'127.0.0.1',resolve);});
    this.origin=`http://${this.host}:${this.server.address().port}/`;return this.origin;
  }
  async preview(files,id){
    const entries=prepareExport(files);
    if(id&&id!==this.id)throw new Error('The workspace changed. Open its folder again.');
    if(!id){this.root=null;this.id=null;this.baseline.clear();}
    this.overlay=new Map(entries.filter(({name,data})=>!id||hash(data)!==this.baseline.get(name)).map(({name,data})=>[name,data]));
    this.deleted=new Set(id?[...this.baseline.keys()].filter(name=>!Object.hasOwn(files,name)):[]);
    return this.start();
  }
  async respond(req,res){
    res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
    try{
      if(!['GET','HEAD','OPTIONS'].includes(req.method)){res.writeHead(405);res.end();return;}
      if(req.headers.host!==`${this.host}:${this.server.address().port}`){res.writeHead(404);res.end();return;}
      if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
      let name=decodeURIComponent(new URL(req.url,this.origin).pathname.slice(1));if(!name||name.endsWith('/'))name+='index.html';
      if(!safePath(name)||name.split('/').some(part=>part.startsWith('.'))||this.deleted.has(name)){res.writeHead(404);res.end();return;}
      let data=this.overlay.get(name);
      if(!data&&this.root){const file=await ensureExportPath(this.root,name);data=await fs.readFile(file);}
      if(!data){res.writeHead(404);res.end();return;}
      const ext=name.split('.').at(-1).toLowerCase();res.setHeader('Content-Type',Object.hasOwn(types,ext)?types[ext]:'application/octet-stream');res.setHeader('Content-Length',data.length);res.writeHead(200);res.end(req.method==='HEAD'?undefined:data);
    }catch(error){res.writeHead(error.code==='ENOENT'?404:400);res.end('File unavailable');}
  }
  async save(files,id){
    if(!this.root||id!==this.id)throw new Error('Open the workspace folder before saving.');
    const entries=prepareExport(files),names=new Set(entries.map(file=>file.name));
    const changed=entries.filter(({name,data})=>hash(data)!==this.baseline.get(name));
    const deleted=[...this.baseline.keys()].filter(name=>!names.has(name));
    // Check all affected files before writing any; external changes are never silently overwritten.
    for(const name of [...changed.map(file=>file.name),...deleted]){
      const file=await ensureExportPath(this.root,name);let actual;
      try{actual=hash(await fs.readFile(file));}catch(error){if(error.code!=='ENOENT')throw error;}
      if(actual!==this.baseline.get(name))throw new Error(`File changed on disk: ${name}. Reload the folder before saving.`);
    }
    for(const {name,data}of changed){const file=await ensureExportPath(this.root,name,true);await fs.writeFile(file,data);this.baseline.set(name,hash(data));}
    for(const name of deleted){await fs.unlink(await ensureExportPath(this.root,name));this.baseline.delete(name);}
    this.overlay.clear();this.deleted.clear();return {saved:changed.length,deleted:deleted.length};
  }
  close(){return this.server?new Promise(resolve=>{this.server.close(resolve);this.server.closeAllConnections();}):Promise.resolve();}
}
module.exports={Workspace};
