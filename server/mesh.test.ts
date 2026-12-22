import test from 'node:test';
import assert from 'node:assert/strict';
import {requestMesh,meshUrl} from './mesh';
const id='wavespeed-3d:bytedance/seed3d-2.0/image-to-3d';
test('upload once then send only the returned URL to Seed3D',async()=>{
 let calls=0;
 const image='https://cdn.example/file.png?token=sample';
 await requestMesh(id,'ignored','data:image/png;base64,YWJj','test',async(url,options)=>{
   calls++;
   if(calls===1){
     assert.ok(options?.body instanceof FormData);
     assert.equal(options.body.get('file') instanceof Blob,true);
     return Response.json({data:{download_url:image}});
   }
   assert.equal(url,'https://api.wavespeed.ai/api/v3/bytedance/seed3d-2.0/image-to-3d');
   assert.deepEqual(JSON.parse(String(options?.body)),{image});
   return Response.json({code:200});
 });
 assert.equal(calls,2);
});
test('invalid photo, failed upload and missing input stop before generation',async()=>{
 let calls=0;
 for(const source of [undefined,'file:///abc','data:image/png;base64,YWJj']){
   await assert.rejects(requestMesh(id,'a vase',source,'test',async()=>{calls++;return Response.json({},{status:400})}));
 }
 assert.equal(calls,1);
});
test('text only mesh request',async()=>{
 await requestMesh('wavespeed-3d:test/text-to-3d','a vase',undefined,'test',async(_,options)=>{
   assert.deepEqual(JSON.parse(String(options?.body)),{prompt:'a vase'});
   return Response.json({code:200});
 });
});
test('accept signed model URLs and reject previews',()=>{
 const url='https://example.com/object.glb?signature=test';
 assert.equal(meshUrl(url),url);
 assert.throws(()=>meshUrl('https://example.com/photo.png'));
});
