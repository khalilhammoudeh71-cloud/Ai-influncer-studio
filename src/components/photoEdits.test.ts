import test from 'node:test';
import assert from 'node:assert/strict';
import {selection,blend,skinPrompt} from './photoEdits';
test('an empty or erased selection blocks dispatch',()=>{
  assert.throws(()=>selection(new Uint8ClampedArray(16),2),/Brush/);
});
test('retake centers on the brush and preserves every unpainted pixel',()=>{
  const mask=new Uint8ClampedArray(16); mask[7]=191;
  assert.deepEqual(selection(mask,2),{x:-127,y:-128,size:256});
  const pixels=new Uint8ClampedArray(16).fill(50);
  blend(pixels,new Uint8ClampedArray(16).fill(200),mask);
  assert.deepEqual([...pixels],[50,50,50,50,200,200,200,50,50,50,50,50,50,50,50,50]);
});
test('skin area and strength change the instructions',()=>{
  assert.match(skinPrompt('Face',0.3),/body untouched.*30%/);
  assert.match(skinPrompt('Body',0.9),/face untouched.*90%/);
  assert.match(skinPrompt('Face & body',0.5),/face and body.*50%/);
});
import {inpaintRequest,subjectModel} from './photoEdits';
test('remove needs no prompt and ignores stale reference and instructions',()=>{
  const r=inpaintRequest('Remove','stale','private','model');
  assert.equal(r.reference,undefined);
  assert.doesNotMatch(r.prompt,/stale|private/);
  assert.match(r.prompt,/Reconstruct/);
});
test('text replace requires instructions and never sends an upload',()=>{
  assert.throws(()=>inpaintRequest('Replace with text',' ','private','model'));
  const r=inpaintRequest('Replace with text','blue mug','private','model');
  assert.equal(r.reference,undefined);
  assert.match(r.prompt,/blue mug/);
});
test('insert requires an image, routes two inputs, and allows optional directions',()=>{
  assert.throws(()=>inpaintRequest('Add from image','','','model'));
  const r=inpaintRequest('Add from image','','reference','model');
  assert.equal(r.model,subjectModel);
  assert.equal(r.reference,'reference');
  assert.match(inpaintRequest('Add from image','face left','reference','model').prompt,/face left/);
});
