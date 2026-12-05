import test from 'node:test';
import assert from 'node:assert/strict';
import { starter, parseProject, exportFiles, standalone, cleanHTML, createPage, currentPage, validateFilename, nextFilename } from '../src/document.ts';
const fresh = () => structuredClone(starter);

test('v2 projects round-trip all pages, shared and local sources', () => {
  const p=fresh();p.pages.push(createPage('about.html','About','<h1>About</h1>'));
  p.pages[1].css='h1 {color:red}';p.pages[1].js='window.about=true;';p.activePageId=p.pages[1].id;
  assert.deepEqual(parseProject(JSON.stringify(p)),p);
});
test('v1 projects migrate without losing content or styles/scripts', () => {
  const legacy={version:1,name:'Legacy',html:'<h1>Hi</h1>',css:'body{color:red}',js:'window.legacy=true;'};
  const p=parseProject(JSON.stringify(legacy));assert.equal(p.version,2);assert.equal(p.name,'Legacy');assert.equal(currentPage(p).filename,'index.html');assert.equal(currentPage(p).title,'Legacy');assert.equal(currentPage(p).html,legacy.html);assert.equal(p.css,legacy.css);assert.equal(p.js,legacy.js);
});
test('malformed and empty projects are rejected', () => {
  for(const p of [null,{}, {...starter,version:3}, {...starter,js:null}, {...starter,pages:[]}, {...starter,pages:[null]}, {...starter,pages:[{...starter.pages[0],html:[]}]}]) assert.throws(()=>parseProject(JSON.stringify(p)));
  assert.throws(()=>parseProject('not json'));
});
test('duplicate page IDs and filenames, traversal and excess pages are rejected', () => {
  const p=fresh();
  for(const second of [{...p.pages[0],id:'other',filename:'INDEX.HTML'},{...p.pages[0],filename:'about.html'},{...p.pages[0],id:'other',filename:'../secret.html'}]) assert.throws(()=>parseProject(JSON.stringify({...p,pages:[p.pages[0],second]})));
  assert.throws(()=>parseProject(JSON.stringify({...p,pages:Array.from({length:101},(_,i)=>({...p.pages[0],id:String(i),filename:`page-${i}.html`}))})));
});
test('missing active page falls back to first page',()=>{
  const p=parseProject(JSON.stringify({...starter,activePageId:'missing'}));assert.equal(p.activePageId,p.pages[0].id);
});
test('filename validation and generation prevent collisions',()=>{
  const p=fresh();for(const name of ['../index.html','/index.html','styles.css','con.html/hi','INDEX.HTML'])assert.throws(()=>validateFilename(p,name));
  validateFilename(p,'about-us.html');validateFilename(p,'docs/about us.html');p.pages.push(createPage('page-1.html'));assert.equal(nextFilename(p),'page-2.html');
});
test('default export links shared CSS and deferred JavaScript', () => {
  const files=exportFiles(starter);assert.deepEqual(Object.keys(files),['index.html','styles.css','script.js']);assert.match(files['index.html'],/<link rel="stylesheet" href="styles.css">/);assert.match(files['index.html'],/<script src="script.js" defer><\/script>/);assert.equal(files['styles.css'],starter.css);assert.equal(files['script.js'],starter.js);
});
test('multipage export keeps local code isolated and exports shared code once', () => {
  const p=fresh(),about=createPage('about.html','About','<a href="index.html">Home</a>');about.css='h1{color:red}';about.js='window.about=true;';p.pages.push(about);
  const files=exportFiles(p);assert.match(files['about.html'],/<title>About<\/title>/);assert.match(files['about.html'],/about.html.css/);assert.match(files['about.html'],/about.html.js/);assert.equal(files['about.html.css'],about.css);assert.equal(files['about.html.js'],about.js);assert.ok(!files['index.html'].includes('about.html.js'));assert.match(files['about.html'],/href="index.html"/);
});
test('html and htm pages get distinct asset filenames',()=>{
  const p=fresh();p.pages[0].css='one';const page=createPage('index.htm');page.css='two';p.pages.push(page);const f=exportFiles(p);assert.equal(f['index.html.css'],'one');assert.equal(f['index.htm.css'],'two');
});
test('exports remove editor IDs while preserving authored attributes', () => {
  assert.equal(cleanHTML('<h1 data-ugid="u1" id="hello" class="title">Hi</h1>'),'<h1 id="hello" class="title">Hi</h1>');
});
test('page titles are escaped in both export formats', () => {
  const p=fresh();p.pages[0].title='<script>alert("x")</script>';
  for(const html of [exportFiles(p)['index.html'],standalone(p)]) assert.match(html,/<title>&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt;<\/title>/);
});
test('standalone uses active page, combines scopes and protects boundaries', () => {
  const p=fresh(),page=createPage('about.html','About','<main>About</main>');page.css='p::after { content: "</style>"; }';page.js='console.log("</script>");';p.pages.push(page);p.activePageId=page.id;
  const html=standalone(p);assert.equal((html.match(/<\/script>/g)||[]).length,1);assert.equal((html.match(/<\/style>/g)||[]).length,1);assert.match(html,/<body><main>About<\/main>/);assert.ok(html.includes(p.css));assert.ok(html.includes('Made with Umbra GWD'));
});
