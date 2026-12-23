import test from 'node:test';
import assert from 'node:assert/strict';
import {skinWeights,soften} from './videoSkinFilter';

test('separates body and face and drops stale detections after movement',()=>{
  const face=Float32Array.of(1,0,0),body=Float32Array.of(0,1,0);
  assert.deepEqual(skinWeights(face,body,'Body',face),body);
  assert.deepEqual(skinWeights(face,body,'Face'),face);
  assert.deepEqual([...skinWeights(face,body,'Face & body')],[1,1,0]);
  const soft=skinWeights(face,Float32Array.of(.7),'Body',Float32Array.of(.6));
  assert.ok(soft[0]>.5&&soft[0]<.6);
});
test('smoothing and highlighting leave unselected pixels and alpha intact',()=>{
  for(const highlight of [true,false]){
    const data=Uint8ClampedArray.of(90,90,90,255,90,90,90,255);
    assert.equal(soften(data,new Uint8ClampedArray(8).fill(100),2,1,Float32Array.of(1,0),2,1,1,highlight),.5);
    assert.deepEqual([...data.slice(3)],[255,90,90,90,255]);
    assert.ok(highlight?data[0]<90:data[0]>90);
  }
});

test('portrait lifts midtones while protecting nearby edges and unselected skin',()=>{
  const pixels=new Uint8ClampedArray(7*4).fill(115);
  const blurred=pixels.slice();
  blurred[1]=0;
  soften(pixels,blurred,7,1,Float32Array.of(1,1,1,1,1,1,0),7,1,1,false,'portrait');
  assert.equal(pixels[2*4],115);
  assert.ok(pixels[4*4]>115);
  assert.equal(pixels[6*4],115);
  assert.equal(pixels[4*4+3],115);
});

test('stills retain fine contrast and spare highlights at maximum strength',()=>{
  const data=new Uint8ClampedArray(3*3*4).fill(120);
  const blur=data.slice();
  data.fill(130,16,19);
  data.fill(255,32,35);
  const mask=new Float32Array(9).fill(1);
  const original=data.slice();
  soften(data,blur,3,3,mask,3,3,0,false,'skin');
  assert.deepEqual(data,original);
  soften(data,blur,3,3,mask,3,3,1,false,'skin');
  assert.ok(data[16]>=127 && data[16]<130);
  assert.equal(data[32],255);
});
