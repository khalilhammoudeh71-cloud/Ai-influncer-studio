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

test('mesh polling stays pending until a model is available and skips previews',async()=>{
 const mesh=await import('./mesh');
 assert.equal(mesh.meshResult({data:{status:'processing',outputs:[]}}),null);
 assert.equal(mesh.meshResult({data:{status:'completed',outputs:['https://cdn.test/a.png','https://cdn.test/a.glb']}}),'https://cdn.test/a.glb');
 assert.throws(()=>mesh.meshResult({data:{status:'failed'}}));
});
test('only the submitting account can poll a mesh ticket',async()=>{
 const mesh=await import('./mesh');
 const ticket=mesh.meshTicket({id:'abc123',user:'a'},'key');
 assert.equal(mesh.readMeshTicket(ticket,'a','key').id,'abc123');
 assert.throws(()=>mesh.readMeshTicket(ticket,'b','key'));
 assert.throws(()=>mesh.readMeshTicket(ticket+'x','a','key'));
});
