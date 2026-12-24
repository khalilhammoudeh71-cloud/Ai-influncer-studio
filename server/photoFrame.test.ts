import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Jimp} from 'jimp';
import {preparePhotoFrame,referenceFrame} from './photoFrame';
import {framePlan,bodyDirection,tattooDirection} from '../shared/photoFrame';
const read=(s:string)=>Jimp.read(Buffer.from(s.split(',')[1],'base64'));
const sample=async(w:number,h:number,color:number)=>'data:image/png;base64,'+(await new Jimp({width:w,height:h,color}).getBuffer('image/png')).toString('base64');
test('body preserves tall framing and transparency inside a brush mask',async()=>{
  const frame=await preparePhotoFrame(await sample(307,621,0xff0000ff),{kind:'body'},await sample(307,621,0));
  const mask=await read(frame.mask!);
  assert.equal(mask.getPixelColor(512,512),0);
  assert.equal(mask.getPixelColor(0,0),255);
  const image=await read(await frame.finish(frame.input));
  assert.deepEqual([image.width,image.height],[307,621]);
  assert.equal(image.getPixelColor(150,300),0xff0000ff);
});
test('zoom restores source pixels even when the model repaints everything',async()=>{
  const frame=await preparePhotoFrame(await sample(200,100,0xff0000ff),{kind:'extend',directions:['zoom'],zoom:50});
  const stencil=await read(frame.mask!);
  assert.equal(stencil.getPixelColor(0,0),0xffffffff);
  assert.equal(stencil.getPixelColor(512,512),0x000000ff);
  assert.equal(stencil.getPixelColor(180,512),0xffffffff);
  assert.equal((await read(frame.input)).getPixelColor(169,512),0xff0000ff);
  const result=await read(await frame.finish(await sample(1024,1024,0x00ff00ff)));
  assert.deepEqual([result.width,result.height],[300,150]);
  assert.equal(result.getPixelColor(49,25),0x00ff00ff);
  assert.equal(result.getPixelColor(50,25),0xff0000ff);
  assert.equal(result.getPixelColor(249,124),0xff0000ff);
});
test('left and bottom keep the right and top anchored',()=>{
  const p=framePlan(300,100,{kind:'extend',directions:['left','down'],zoom:50});
  assert.deepEqual([p.w,p.h,p.left,p.top],[450,150,150,0]);
});
test('athletic preset preserves build and shape slider is relative',()=>{
  assert.match(bodyDirection('muscle',0,'athletic'),/Preserve existing definition and size/);
  assert.match(bodyDirection('morph',20,'lean'),/subtly fuller/);
  assert.match(bodyDirection('morph',-70,'lean'),/noticeably slimmer/);
});
test('brightness correction stays outside the source and fades out',async()=>{
  const {matchBorder}=await import('./photoFrame');
  const image=new Jimp({width:320,height:320,color:0x707070ff});
  image.composite(new Jimp({width:240,height:240,color:0x808080ff}),40,40);
  matchBorder(image.bitmap,40,40,240,240);
  for(const x of [39,40,279,280]) assert.equal(image.getPixelColor(x,150),0x808080ff);
  assert.equal(image.getPixelColor(10,150),0x707070ff);
});

test('location and room frames keep native portrait and landscape proportions',async()=>{
  for(const [w,h,ratio] of [[80,120,'2:3'],[120,90,'4:3']] as const){
    const original=await sample(w,h,0xff0000ff);
    const frame=await referenceFrame(original);
    assert.equal(frame.ratio,ratio);
    assert.equal(await frame.finish(original),original);
    const corrected=await read(await frame.finish(await sample(120,120,0xff0000ff)));
    assert.deepEqual([corrected.width,corrected.height],[w,h]);
  }
});

test('tattoos follow anatomical sides and preserve framing',()=>{
  assert.match(tattooDirection('compass','Left Arm'), /left arm is on viewer right/);
  assert.match(tattooDirection('compass','Right Arm'), /right arm is on viewer left/);
  const chest=tattooDirection('  compass  ','Chest');
  assert.match(chest,/Chest\. Design: compass\./);
  assert.doesNotMatch(chest,/viewer/);
  assert.match(chest,/exact crop and any solid padding/);
});

test('downward extension discards model borders and preserves the source area',async()=>{
  const frame=await preparePhotoFrame(await sample(256,256,0x345678ff),{kind:'extend',directions:['down'],zoom:50});
  const input=await read(frame.input);
  assert.equal(input.getPixelColor(1023,1023),0x345678ff);
  const output=new Jimp({width:1024,height:1024,color:0x773322ff});
  output.composite(new Jimp({width:896,height:896,color:0xeeeeeeff}),64,64);
  const result=await read(await frame.finish('data:image/png;base64,'+(await output.getBuffer('image/png')).toString('base64')));
  assert.deepEqual([result.width,result.height],[256,384]);
  assert.equal(result.getPixelColor(128,255),0x345678ff);
  for(const x of [0,128,255])assert.equal(result.getPixelColor(x,383),0xeeeeeeff);
});
