import test from 'node:test';
import assert from 'node:assert/strict';
import {donorCrop,portraitReference} from './donorCrop';
const face={kind:'face' as const,x:.5,y:.32,width:.36};
test('the reference includes forehead, jaw and beard with context',()=>{
  assert.deepEqual(donorCrop(1000,1000,[face]),{left:239,top:59,size:522});
  assert.deepEqual(donorCrop(1000,800,[{...face,x:.9,y:.1}]),{left:478,top:0,size:522});
});
test('never guess among multiple faces or enlarge a tiny detection',()=>{
  for(const boxes of [[],[face,face],[{...face,width:.05}]])assert.equal(donorCrop(1000,1000,boxes),undefined);
  assert.equal(donorCrop(1000,400,[face]),undefined);
});
test('detection failures and timeouts preserve the original donor',async()=>{
  assert.equal(await portraitReference('original',async()=>{throw Error('offline')}),'original');
  assert.equal(await portraitReference('original',()=>new Promise(()=>{}),5),'original');
  assert.equal(await portraitReference('original',async()=>'close'),'close');
});
