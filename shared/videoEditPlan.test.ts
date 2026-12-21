import test from 'node:test';
import assert from 'node:assert/strict';
import {editPlan} from './videoEditPlan';

test('use native length where supported and split by model',()=>{
  for(const [id,count] of [['alibaba/wan-3.0/video-edit',2],['bytedance/seedance-2.0/video-edit',2],['kling-video-o1/edit',3],['runwayml/aleph-2',1],['other',6]] as const){
    const parts=editPlan('wavespeed-v2v:'+id,30);
    assert.equal(parts.length,count);
    assert.equal(parts[0].start,0);
    assert.equal(parts.at(-1)?.end,30);
    parts.forEach((p,i)=>{
      if(i)assert.equal(p.start,parts[i-1].end);
      assert.equal(p.duration,30/count);
    });
  }
});
test('balance fractional edits and preserve offsets without tiny trailing requests',()=>{
  assert.equal(editPlan('wan-3.0',15).length,1);
  const parts=editPlan('seedance-2.0',15.2,3);
  assert.equal(parts[0].duration,8);
  assert.equal(parts[0].end,10.6);
  assert.equal(parts[1].start,10.6);
  assert.equal(parts[1].end,18.2);
  assert.equal(editPlan('seedance-2.0',.6)[0].duration,4);
  for(const n of [0,-1,NaN,31,Infinity])assert.throws(()=>editPlan('wan-3.0',n));
});
