import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bananaImage,bananaPrice} from './nanoBanana3';
test('Google interactions sends resolution and reference and reads only generated output',async()=>{
 assert.deepEqual(['1k','2k','4k','8k'].map(bananaPrice),[.0336,.0504,.113,.3402]);
 assert.throws(()=>bananaPrice('3k'));
 const output=await bananaImage('mock',[{inlineData:{mimeType:'image/jpeg',data:'source'}},{text:'flowers'}],'1:1','2k',async(url,init)=>{
   assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/interactions');
   const request=JSON.parse(String(init?.body));
   assert.equal(request.model,'gemini-nano-banana-3');
   assert.equal(request.input[0].data,'source');
   assert.equal(request.response_format.image_size,'2K');
   assert.equal(request.store,false);
   return Response.json({steps:[{type:'user_input',content:request.input},{type:'model_output',content:[{type:'image',data:'result'}]}]});
 });
 assert.equal(output,'data:image/png;base64,result');
});
