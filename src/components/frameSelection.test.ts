import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chooseFrames,frameSize,motionWindow,sampleTimes,shotView,type Candidate} from './frameSelection';

const shot=(args:Partial<Candidate>={}):Candidate=>({
  yaw:0,pitch:0,roll:0,time:0,smile:0,brow:0,jaw:0,quality:.85,
  vector:new Float32Array([1,0]),signature:new Uint8Array([100,104,108]),...args,
});
test('2K exports preserve landscape, vertical and square dimensions',()=>{
  assert.deepEqual(frameSize(3840,2160),{width:2048,height:1152});
  assert.deepEqual(frameSize(720,1280),{width:1152,height:2048});
  assert.deepEqual(frameSize(512,512),{width:2048,height:2048});
});
test('samples cover both ends in order without decoding every second of long recordings',()=>{
  for(const seconds of [.1,3,6,7.1,60,600,7200]){
    const t=sampleTimes(seconds,6);
    assert.ok(t[0]>=0 && t[0]<.1 && t.length<=126);
    assert.ok(t.at(-1)!<seconds && t.at(-1)!>seconds-.36);
    assert.ok(t.every((x,i)=>!i||x>t[i-1]));
  }
});
test('a strong front frame anchors distinct expressions and opposite sides of the same face',()=>{
  const front=shot(),left=shot({yaw:-38,time:1}),right=shot({yaw:34,time:2});
  const smile=shot({smile:.8,time:4}),other=shot({vector:new Float32Array([0,1]),time:5,quality:1});
  const {selected,same}=chooseFrames([other,left,front,shot({yaw:1,time:3}),right,smile,shot({yaw:60,time:6,quality:0})],7);
  assert.equal(selected[0],front);
  assert.deepEqual(new Set(selected),new Set([front,left,right,smile]));
  assert.ok(!same.includes(other));
  assert.equal(shotView(smile),'expression');
  assert.equal(shotView(left),'three-quarter');
  assert.equal(shotView(shot({yaw:-59})),'profile');
});
test('only requested photos are returned and a still video produces one view',()=>{
  assert.equal(chooseFrames([shot(),shot({yaw:39})],1).selected.length,1);
  assert.equal(chooseFrames([shot(),shot({time:4})],6).selected.length,1);
  assert.throws(()=>chooseFrames([],3),/solo face/);
  assert.throws(()=>chooseFrames([shot({quality:.2})],3),/sharp/);
});
test('motion uses a contiguous window, measuring changes even during a blink',()=>{
  const frames=Array.from({length:21},(_,i)=>shot({time:i/5,yaw:i-10,smile:i/20,quality:i===10?0:.8}));
  const take=motionWindow(frames,4);
  assert.ok(take.start>=0 && take.end<=4 && take.end-take.start>=3);
  assert.ok(take.motion.turn>=15 && take.motion.smile>.7);
  assert.equal(motionWindow(frames.filter(f=>f.time<1.6||f.time>2.4),4),undefined);
});
