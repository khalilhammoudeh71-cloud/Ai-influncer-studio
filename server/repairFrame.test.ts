import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Jimp} from 'jimp';
import {repairBoxes,reviewTask} from '../shared/repair';
import {prepareRepair} from './repairFrame';

const encode=async(image:InstanceType<typeof Jimp>)=>'data:image/png;base64,'+(await image.getBuffer('image/png')).toString('base64');
test('invalid or reversed regions cannot broaden the repair',()=>{
  assert.deepEqual(repairBoxes([[],null,[0,0,1001,300],[100,100,0,200],[0,'1',20,20],[1,2,3,4]]),[[1,2,3,4]]);
  assert.match(reviewTask('Fix fingers'),/Fix fingers/);
});
test('repair restores the original frame and protects pixels between regions',async()=>{
  const input=await encode(new Jimp({width:240,height:360,color:0xff0000ff}));
  const frame=await prepareRepair(input,[[50,100,150,250],[850,700,950,900]]);
  const output=await frame.finish(await encode(new Jimp({width:512,height:512,color:0x00ff00ff})));
  const image=await Jimp.read(Buffer.from(output.split(',')[1],'base64'));
  assert.deepEqual([image.width,image.height],[240,360]);
  assert.equal(image.getPixelColor(40,36),0x00ff00ff);
  assert.equal(image.getPixelColor(190,324),0x00ff00ff);
  assert.equal(image.getPixelColor(120,180),0xff0000ff);
  await assert.rejects(frame.finish(input),/framing/);
  await assert.rejects(prepareRepair(input,[]),/Select/);
});

test('uncertain features stay separate from confirmed repairs and within frame',async()=>{
  const {reviewAreas}=await import('../shared/repair');
  const {repairParts}=await import('./repairReview');
  const input=await encode(new Jimp({width:240,height:360,color:0xff0000ff}));
  const parts=await repairParts(input.split(',')[1],'Check the fingers');
  assert.equal(parts.length,6);
  assert.match(JSON.stringify(parts[0]),/Check the fingers/);
  assert.deepEqual(reviewAreas([{label:'hand',box:[0,900,100,1000]},{label:'eye',box:[0,0,0,0]},null]),
    [{label:'hand',box:[0,880,120,1000]}]);
});
