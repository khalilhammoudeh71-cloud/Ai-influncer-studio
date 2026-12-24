import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rolePrompt} from './referenceRoles';

test('two people are distinct inputs for face replacement',()=>{
  assert.match(rolePrompt('face-only','keep framing')!, /DIFFERENT person.*keep framing/);
});
test('solo and presenter photos have distinct subjects',()=>{
  assert.match(rolePrompt('product-only','green marble')!, /No model.*green marble/);
  assert.match(rolePrompt('product-presenter','show label')!, /Image 2 is only the product.*show label/);
});
test('shoot uses the second image for styling instead of composition',()=>{
  assert.match(rolePrompt('shoot','Watch')!, /Do not duplicate.*Watch/);
});
test('other workflows keep their normal identity instructions',()=>{
  for (const role of [undefined,null,{},'toString','other']) assert.equal(rolePrompt(role,'test'),undefined);
});
test('room controls camera and location edits preserve foreground',()=>{
  assert.match(rolePrompt('scene','Stand beside the chair')!,/Image 2 is the fixed camera view.*Stand beside the chair/);
  assert.match(rolePrompt('location','Paris')!,/foreground.*aspect ratio.*Paris/);
});
test('group references describe distinct people instead of alternate views',()=>{
  const prompt=rolePrompt('group','Reference 1 on the left: A. Reference 2 on the right: B.')!;
  assert.match(prompt,/DIFFERENT person.*Never merge.*Reference 1 on the left: A.*right: B/);
});
