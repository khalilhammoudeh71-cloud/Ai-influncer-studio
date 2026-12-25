import test from 'node:test';
import assert from 'node:assert/strict';
import {checkRange,replacementTime} from './retakeVideo';
test('only frames within selected interval are replaced and retimed',()=>{
  checkRange(4,6,10);
  assert.equal(replacementTime(3.99,4,6,5),null);
  assert.equal(replacementTime(4,4,6,5),0);
  assert.equal(replacementTime(5,4,6,5),2.5);
  assert.equal(replacementTime(6,4,6,5),null);
});
test('bad time ranges are blocked before sending media',()=>{
  for(const [a,b] of [[-1,1],[3,3],[5,4],[1,11],[NaN,2]])assert.throws(()=>checkRange(a,b,10));
});

import {cutWeight} from './retakeVideo';
import {clearTiles,detailLoss,faceAllowance} from './obstructionRepair';

test('retakes fade only along boundaries with original footage',()=>{
  assert.equal(cutWeight(0,0,4,4),1);
  assert.equal(cutWeight(2,1,3,4),1);
  assert.equal(cutWeight(1,1,3,4),0);
  assert.ok(cutWeight(2.95,1,3,4)<.5);
  assert.equal(cutWeight(3.99,1,4,4),1);
});
test('detail loss needs a large change and matching clear frames on both sides',()=>{
  const grid=(x:number)=>new Float32Array(24*24).fill(x);
  const clear={mean:grid(75),detail:grid(12)},blur={mean:grid(145),detail:grid(1)};
  assert.equal(detailLoss(clear,blur,clear),true);
  assert.equal(detailLoss(clear,clear,clear),false);
  assert.equal(detailLoss(clear,blur,blur),false);
  blur.detail.fill(12,15);
  assert.equal(detailLoss(clear,blur,clear),false);
});
test('near frames retain localized motion and exclude large occlusions',()=>{
  const grid=(value:number)=>new Float32Array(24*24).fill(value);
  const stable={mean:grid(65),detail:grid(10)};
  const moving={mean:grid(65),detail:grid(10)};
  const finger=24*15+15;
  moving.mean[finger]=160;
  moving.detail[finger]=1;
  // Broad foreground blur at a corner also tests a clipped neighborhood.
  for(let y=0;y<7;y++)for(let x=0;x<7;x++){
    moving.mean[y*24+x]=155;
    moving.detail[y*24+x]=1;
  }
  const mask=clearTiles(stable,moving,stable);
  assert.equal(mask[0],0);
  assert.equal(mask[3*24+3],0);
  assert.equal(mask[finger],1);
  assert.equal(mask[23],1);
  assert.ok(mask.every(v=>v>=0&&v<=1));
});
test('protect expressions and feather around faces at different aspect ratios',()=>{
  const faces=[{kind:'face' as const,x:.5,y:.4,width:.2}];
  for(const aspect of [.5625,1,16/9]){
    assert.equal(faceAllowance(.5,.4,aspect,faces),0);
    assert.equal(faceAllowance(.5,.4+.08*aspect,aspect,faces),0);
    assert.equal(faceAllowance(.7,.4,aspect,faces),1);
    const edge=faceAllowance(.6,.4,aspect,faces);
    assert.ok(edge>0&&edge<1);
  }
  assert.equal(faceAllowance(.5,.4,1,[]),1);
});
