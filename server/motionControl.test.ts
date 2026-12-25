import test from 'node:test';
import assert from 'node:assert/strict';
import {motionControl,motionResult} from './motionControl';
const keys={fal:'primary',wave:'backup'};
const image='https://example.com/person.jpg',video='https://example.com/clip.mp4';
test('fal accepts hosted references and returns a pollable job',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async(url:string,init:RequestInit)=>{
    if(url.endsWith('/status'))return Response.json({status:'COMPLETED'});
    if(url.endsWith('/requests/test'))return Response.json({video:{url:video}});
    const body=JSON.parse(String(init.body));
    assert.ok(url.endsWith('/v3/standard/motion-control'));
    assert.equal(body.image_url,image);
    assert.equal(body.video_url,video);
    return Response.json({request_id:'test'});
  });
  const job=await motionControl(image,video,keys);
  assert.equal(job,'fal3_test');
  const result=await motionResult(job,keys);
  assert.ok(result && 'videoUrl' in result);
  assert.equal(result.videoUrl,video);
  assert.equal(mock.mock.callCount(),3);
});
test('WaveSpeed receives its own field names after a rejected submission',async t=>{
  t.mock.method(globalThis,'fetch',async(url:string,init:RequestInit)=>{
    if(url.includes('fal.run'))return new Response(null,{status:429});
    if(url.endsWith('/result'))return Response.json({data:{status:'completed',outputs:[video]}});
    assert.ok(url.endsWith('/kwaivgi/kling-v3.0-std/motion-control'));
    const body=JSON.parse(String(init.body));
    assert.equal(body.image,image);
    assert.equal(body.video,video);
    return Response.json({data:{id:'test'}});
  });
  const job=await motionControl(image,video,keys);
  assert.equal(job,'wave3_test');
  const result=await motionResult(job,keys);
  assert.ok(result && 'videoUrl' in result);
  assert.equal(result.videoUrl,video);
});
test('uncertain submission cannot trigger another paid job',async t=>{
  const mock=t.mock.method(globalThis,'fetch',async()=>{throw Error('network failure')});
  await assert.rejects(motionControl(image,video,keys),/network failure/);
  assert.equal(mock.mock.callCount(),1);
});
test('pending is distinct from a terminal failure',async t=>{
  let status='IN_PROGRESS';
  t.mock.method(globalThis,'fetch',async()=>Response.json({status}));
  assert.equal(await motionResult('fal_test',keys),null);
  status='FAILED';
  const result=await motionResult('fal_test',keys);
  assert.ok(result && 'error' in result && result.error);
});

test('economy jobs and existing tickets retain the original model',async t=>{
  t.mock.method(globalThis,'fetch',async(url:string)=>{
    if(url.endsWith('/status'))return Response.json({status:'COMPLETED'});
    if(url.endsWith('/requests/old'))return Response.json({video:{url:video}});
    assert.ok(url.endsWith('/v2.6/standard/motion-control'));
    return Response.json({request_id:'old'});
  });
  const job=await motionControl(image,video,keys,'2.6');
  assert.equal(job,'fal_old');
  const result=await motionResult(job,keys);
  assert.ok(result && 'model' in result && result.model.includes('/v2.6/'));
});
