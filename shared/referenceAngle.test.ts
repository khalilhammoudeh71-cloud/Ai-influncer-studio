import test from 'node:test';
import assert from 'node:assert/strict';
import { renderReferenceAngle, approveRenderedReference } from './referenceAngle';

test('renders the requested angle without approving or replacing the source',async()=>{
 let request:any;
 const result=await renderReferenceAngle('original','profile-right',async input=>{request=input;return {imageUrl:'preview'};});
 assert.equal(request.imageBase64,'original');
 assert.equal(request.horizontalAngle,3);
 assert.equal(result.image,'preview');
 assert.equal(result.view,'profile');
 assert.equal(result.approved,false);
});
test('rejects a missing or unchanged render instead of treating the original as a preview',async()=>{
 await assert.rejects(renderReferenceAngle('original','front',async()=>({imageUrl:'original'})),/new preview/);
 await assert.rejects(renderReferenceAngle('original','front',async()=>({})),/new preview/);
});
test('approval requires a successful identity check and preserves the selected view',async()=>{
 const candidate={image:'preview',view:'profile' as const,approved:false};
 await assert.rejects(approveRenderedReference(candidate,async()=>({status:'uncertain',reasons:['Identity could not be confirmed']})),/Identity could not be confirmed/);
 const approved=await approveRenderedReference(candidate,async()=>({status:'passed'}));
 assert.equal(approved.approved,true); assert.equal(approved.view,'profile');
 assert.equal(candidate.approved,false);
});
