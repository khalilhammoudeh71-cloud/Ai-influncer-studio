import {test} from 'node:test';
import assert from 'node:assert/strict';
import {acceptCorrection,matchGroup} from './groupCorrection';
import {groupLandmarks,landmarks} from './alignFace';

test('reordered participants are matched by face, strong matches stay put',()=>{
  assert.deepEqual(matchGroup([[.2,.83],[.93,.27]]),[1,-1]);
  assert.deepEqual(matchGroup([[.1,.3,.79],[.65,.21,.15],[.1,.82,.2]]),[2,0,1]);
});
test('skip unclear, unrelated or duplicated identities',()=>{
  assert.deepEqual(matchGroup([[.71,.7],[.32,.44]]),[-1,-1]);
  assert.deepEqual(matchGroup([[.72,.2],[.74,.21]]),[-1,-1]);
  assert.deepEqual(matchGroup([[.9,.1],[.25,.8]]),[-1,1]);
});

test('group detection merges duplicate landmarks and rejects count mismatches',()=>{
  const outputs:Record<string,{data:Float32Array}>={};
  for(const stride of [8,16,32]){
    for(const key of ['cls','obj','kps'])outputs[key+'_'+stride]={data:new Float32Array()};
  }
  const pts=[-2,0,2,0,0,2,-1,4,1,4];
  const scores=new Float32Array(22);
  scores[3]=.92;scores[4]=.91;scores[21]=.98;
  outputs.cls_8=outputs.obj_8={data:scores};
  outputs.kps_8={data:new Float32Array(Array(22).fill(pts).flat())};
  assert.deepEqual(groupLandmarks(outputs,640,2).map(f=>f[2][0]),[24,168]);
  assert.throws(()=>groupLandmarks(outputs,640,3),/count/);
  assert.throws(()=>landmarks(outputs,640),/multiple/);
});

test('a correction must clear the target without affecting other participants',()=>{
  assert.equal(acceptCorrection(.65,.89,[1,1]),false);
  assert.equal(acceptCorrection(.89,.901,[1,1]),false);
  assert.equal(acceptCorrection(.85,.93,[.97,1]),false);
  assert.equal(acceptCorrection(.85,.92,[1,.999]),true);
});
