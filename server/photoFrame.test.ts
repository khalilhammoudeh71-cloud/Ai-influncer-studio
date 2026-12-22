import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Jimp} from 'jimp';
import {preparePhotoFrame} from './photoFrame';
import {framePlan,bodyDirection} from '../shared/photoFrame';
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
  assert.match(bodyDirection('muscle',0,'athletic'),/nearly unchanged/);
  assert.match(bodyDirection('morph',20,'lean'),/subtly fuller/);
  assert.match(bodyDirection('morph',-70,'lean'),/noticeably slimmer/);
});
