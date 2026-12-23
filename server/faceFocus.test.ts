import test from 'node:test';
import assert from 'node:assert/strict';
import {Jimp} from 'jimp';
import {focusFace} from './faceFocus';
const sample=async(w:number,h:number,color:number)=>'data:image/png;base64,'+(await new Jimp({width:w,height:h,color}).getBuffer('image/png')).toString('base64');
test('focus blends only inside the oval and keeps source dimensions',async()=>{
 const frame=await focusFace(await sample(200,100,0x112233ff),{kind:'face',x:.65,y:.3,width:.1});
 const result=await frame.finish(await sample(128,128,0xffffffff));
 const img=await Jimp.read(Buffer.from(result.split(',')[1],'base64'));
 assert.deepEqual([img.width,img.height],[200,100]);
 assert.equal(img.getPixelColor(130,30),0xffffffff);
 for(let x=0;x<200;x++)for(let y=0;y<100;y++){
   if(Math.hypot((x-130)/10,(y-30)/13.2)>=1)assert.equal(img.getPixelColor(x,y),0x112233ff);
 }
});
test('reject invalid focus and changed framing',async()=>{
 await assert.rejects(focusFace('',{kind:'face',x:2,y:.3,width:.1}),/valid face/);
 const frame=await focusFace(await sample(120,120,0xffffffff),{kind:'face',x:.1,y:.1,width:.12});
 await assert.rejects(frame.finish(await sample(80,100,0xffffffff)),/framing/);
});
