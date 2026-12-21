import test from 'node:test';
import assert from 'node:assert/strict';
import { initialMotion, readMotion, writeMotion, animationValue } from '../src/motion.ts';
import { starter, exportFiles } from '../src/document.ts';

test('visual motion round trips through editable CSS and portable export', () => {
  const p=structuredClone(starter),motion=initialMotion();
  motion.frames.push({offset:50,x:30,y:0,scale:1.2,rotate:15,opacity:.5});
  p.pages[0].css=writeMotion('h1 { color: red; }','u123',motion);
  assert.deepEqual(readMotion(p.pages[0].css,'u123'),motion);
  assert.match(p.pages[0].css,/@keyframes umbra-motion-u123/);
  assert.match(p.pages[0].css,/50% \{ opacity: 0.5; transform: translate\(30px, 0px\) scale\(1.2\) rotate\(15deg\)/);
  assert.match(exportFiles(p)['index.html.css'],/@keyframes umbra-motion-u123/);
  assert.match(animationValue('u123',motion),/800ms ease 0ms 1 normal both/);
  assert.equal(writeMotion(p.pages[0].css,'u123',null),'h1 { color: red; }');
});
