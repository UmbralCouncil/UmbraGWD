import {spawn,spawnSync} from 'node:child_process';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
const built=process.env.UMBRA_GWD_PACKAGE||spawnSync('nix',['build','.#default','--no-link','--print-out-paths'],{encoding:'utf8',stdio:['ignore','pipe','inherit']}).stdout?.trim();
if(!built)throw new Error('Build the Nix package or set UMBRA_GWD_PACKAGE to its output path.');
const launcher=await readFile(path.join(built,'bin/umbra-gwd'),'utf8');
const electron=launcher.match(/exec "([^"]+)"/)?.[1];if(!electron)throw new Error('Native Electron launcher not found.');
const root=await mkdtemp(path.join(tmpdir(),'umbra-native-')),display=`:${120+(process.pid%1000)}`;
let xvfb;
try{
  for(const dir of ['site/docs','site/images','site/css','site/js','output','profile'])await mkdir(path.join(root,dir),{recursive:true});
  await writeFile(path.join(root,'site/index.html'),'<!doctype html><html><head><title>Workspace Home</title><meta name="custom" content="preserve me"><link rel="stylesheet" href="/css/site.css"><script type="module" src="/js/main.mjs"></script></head><body><h1>Native workspace</h1><img src="/images/logo.svg"><a href="docs/about.html">About</a></body></html>');
  await writeFile(path.join(root,'site/docs/about.html'),'<!doctype html><html><body><h1>Nested native page</h1><a href="../index.html">Home</a></body></html>');
  await writeFile(path.join(root,'site/images/logo.svg'),'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><path fill="#8b5cf6" d="M0 0h20v20H0z"/></svg>');
  await writeFile(path.join(root,'site/css/site.css'),'body { color: rgb(1, 2, 3); }');
  await writeFile(path.join(root,'site/js/main.mjs'),'import {value} from "./value.mjs"; const data=await fetch("/data.json").then(r=>r.json()); document.body.dataset.ready=value+":"+data.answer;');
  await writeFile(path.join(root,'site/js/value.mjs'),'export const value=42;');
  await writeFile(path.join(root,'site/data.json'),'{"answer":7}');
  xvfb=spawn('Xvfb',[display,'-screen','0','1520x960x24','-nolisten','tcp'],{stdio:'ignore'});
  await new Promise((resolve,reject)=>{const timer=setTimeout(resolve,500);xvfb.once('error',error=>{clearTimeout(timer);reject(error);});});
  const code=await new Promise((resolve,reject)=>{const app=spawn(electron,[path.resolve('tests/native-app.cjs')],{env:{...process.env,DISPLAY:display,CHROME_DEVEL_SANDBOX:'/run/wrappers/bin/__chromium-suid-sandbox',UMBRA_GWD_PACKAGE:built,UMBRA_NATIVE_TEST_ROOT:root},stdio:'inherit'});app.once('error',reject);app.once('exit',code=>resolve(code));});
  if(code!==0)throw new Error(`Native Electron test failed (${code}).`);
}finally{xvfb?.kill();await rm(root,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
