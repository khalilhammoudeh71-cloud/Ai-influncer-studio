import {test} from 'node:test';import assert from 'node:assert/strict';import {runProviderCandidates} from './providerFailover';
test('technical failure tries next equivalent provider and stops on success',async()=>{const seen:string[]=[];const r=await runProviderCandidates(['cheap','backup','third'],async id=>{seen.push(id);return id==='cheap'?{status:503,payload:{error:'temporarily unavailable'}}:{status:200,payload:{url:'result'}}});assert.equal(r.status,200);assert.deepEqual(seen,['cheap','backup']);});
test('policy rejection is returned without trying another provider',async()=>{let calls=0;const r=await runProviderCandidates(['a','b'],async()=>{calls++;return{status:500,payload:{error:'Content flagged as potentially sensitive'}}});assert.equal(calls,1);assert.equal(r.status,500);});
test('insufficient credits is returned without a second charge attempt',async()=>{let calls=0;await runProviderCandidates(['a','b'],async()=>{calls++;return{status:403,payload:{error:'Insufficient credits'}}});assert.equal(calls,1);});
import {checkSubmission,RouteUnavailable} from './providerFailover';
test('no retry after timeout, policy denial, unknown status, or task creation',async()=>{
 for(const payload of [{error:'timeout'},{error:'temporarily unavailable',taskId:'123'},{error:'quota'},{error:'gateway error'}]){
   let calls=0;
   await runProviderCandidates([1,2],async()=>{calls++;return {status:503,payload}});
   assert.equal(calls,1);
 }
 assert.throws(()=>checkSubmission(404,{message:'Model not found'}),RouteUnavailable);
 checkSubmission(404,{message:'Model not found',data:{id:'pending'}});
 checkSubmission(429,{message:'insufficient quota'});
});
