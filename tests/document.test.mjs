import test from 'node:test';
import assert from 'node:assert/strict';
import { starter, parseProject, exportFiles, standalone, cleanHTML } from '../src/document.ts';

test('projects round-trip without losing source code', () => {
  const p={...starter,html:'<main>Hi & hello</main>',css:'body {color: red}',js:'document.body.dataset.ready = "yes";'};
  assert.deepEqual(parseProject(JSON.stringify(p)),p);
});
test('malformed projects are rejected', () => {
  for(const p of [{}, {...starter,version:2}, {...starter,js:null}, {...starter,html:[]}]) assert.throws(()=>parseProject(JSON.stringify(p)));
  assert.throws(()=>parseProject('not json'));
});
test('three-file export links CSS and deferred JavaScript and preserves code', () => {
  const files=exportFiles(starter);
  assert.deepEqual(Object.keys(files),['index.html','styles.css','script.js']);
  assert.match(files['index.html'],/<link rel="stylesheet" href="styles.css">/);
  assert.match(files['index.html'],/<script src="script.js" defer><\/script>/);
  assert.equal(files['styles.css'],starter.css);
  assert.equal(files['script.js'],starter.js);
});
test('exports remove editor IDs while preserving authored attributes', () => {
  assert.equal(cleanHTML('<h1 data-ugid="u1" id="hello" class="title">Hi</h1>'),'<h1 id="hello" class="title">Hi</h1>');
});
test('page titles are escaped in both export formats', () => {
  const p={...starter,name:'<script>alert("x")</script>'};
  for(const html of [exportFiles(p)['index.html'],standalone(p)]) assert.match(html,/<title>&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt;<\/title>/);
});
test('standalone export protects embedded script and style boundaries', () => {
  const p={...starter,html:'<main>Test</main>',css:'p::after { content: "</style>"; }',js:'console.log("</script>");'};
  const html=standalone(p);
  assert.equal((html.match(/<\/script>/g)||[]).length,1);
  assert.equal((html.match(/<\/style>/g)||[]).length,1);
  assert.match(html,/<body><main>Test<\/main>/);
});
