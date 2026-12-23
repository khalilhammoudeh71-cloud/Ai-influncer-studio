import test from 'node:test';
import assert from 'node:assert/strict';
import {faceEdit, productPhoto, shootPrompt, shotDirections} from './photoDirections';
import {automatic, banana, defaults, seedEdit} from '../../shared/studioRouting';

test('solo product photo preserves placement without a presenter',()=>{
  const prompt = productPhoto('Bottle','On green marble',false);
  assert.match(prompt,/On green marble/);
  assert.match(prompt,/without people or hands/);
  assert.doesNotMatch(prompt,/image two|holding/);
  assert.match(productPhoto('Bottle','',true),/image one holding the product from image two/);
});

test('shoot directions distinguish wide, walking and accessory compositions',()=>{
  assert.equal(new Set(shotDirections).size,9);
  const shots = shotDirections.map((_,i)=>shootPrompt('Marina',i));
  assert.ok(shots.every(p=>p.includes('Marina')));
  assert.match(shots[0],/one quarter/);
  assert.match(shots[1],/85%/);
  assert.match(shots[8],/wristwatch.*Exclude the face/);
});

test('reference edit keeps the target first and donor second',()=>{
  assert.match(faceEdit,/Image one is the target.*Image two is the face donor/);
  assert.match(faceEdit,/Preserve the original scalp hair/);
});

test('reference routing respects catalog, mode and quality',()=>{
  for(const key of ['face-reference','product-only']){
    assert.equal(automatic(key,defaults),banana);
    assert.equal(automatic(key,defaults,true,[]),'');
    assert.equal(automatic(key,{...defaults,quality:'premium'}),'openai:gpt-image-2.6-sunburst');
  }
  assert.equal(automatic('product-only',{...defaults,adult:true}),seedEdit);
  assert.equal(automatic('face-swap',defaults),'');
});

test('focused edits keep donor proportions and the original crop alignment',async()=>{
  const {focusedFaceEdit}=await import('./photoDirections');
  assert.ok(focusedFaceEdit.startsWith(faceEdit));
  assert.match(focusedFaceEdit,/exact position and scale/);
  assert.match(focusedFaceEdit,/jaw width.*beard coverage/);
});

test('batch gives the donor exclusive identity and retains the target expression',async()=>{
  const {batchFaceEdit}=await import('./photoDirections');
  assert.match(batchFaceEdit,/image 2 as the ONLY source of facial identity/);
  assert.match(batchFaceEdit,/expression, head angle and lighting/);
  assert.match(batchFaceEdit,/earrings and background/);
});

test('guided batch edits restore sharp features from the donor sheet',async()=>{
  const {guidedBatchEdit,batchSheetEdit}=await import('./photoDirections');
  assert.ok(guidedBatchEdit.startsWith(batchSheetEdit));
  assert.match(guidedBatchEdit,/soft area in image 1.*sharp, detailed face from image 2/);
  assert.doesNotMatch(batchSheetEdit,/soft area/);
});
