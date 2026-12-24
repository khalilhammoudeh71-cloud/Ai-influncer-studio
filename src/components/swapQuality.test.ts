import {test} from 'node:test';
import assert from 'node:assert/strict';
import {bestSwap,maskEditors,retryBelow,swapPlan,useGuidedRetry} from './swapQuality';
import {faceTransform} from './alignFace';
const ids=['google:nano-banana-3',...maskEditors];
function trial(values:number[]){
  let calls=0;
  return {
    generate:async(model:string)=>({model,imageUrl:String(calls++)}),
    score:async(url:string)=>values[Number(url)],
  };
}
test('economy sends one edit without scoring',async()=>{
  const result=await bestSwap(ids,'economy',trial([]).generate,async()=>{throw Error()});
  assert.equal(result.attempts,1);
  assert.equal(result.warning,'');
});
test('balanced preserves good matches and stops after one retry',async()=>{
  for(const [values,count,pick] of [[[retryBelow],1,'0'],[[.2,.4,.8],2,'1'],[[.3,.1],2,'0']] as const){
    const t=trial([...values]);
    const r=await bestSwap(ids,'balanced',t.generate,t.score);
    assert.equal(r.attempts,count);
    assert.equal(r.winner.imageUrl,pick);
  }
});
test('premium keeps the best of three and stops',async()=>{
  const t=trial([.55,.63,.4,.99]);
  const r=await bestSwap(ids,'premium',t.generate,t.score);
  assert.equal(r.attempts,3);
  assert.equal(r.winner.model,ids[1]);
});
test('failed or unavailable scoring cannot authorize extra work',async()=>{
  for(const score of [undefined,async()=>NaN,async()=>{throw Error()}]){
    const r=await bestSwap(ids,'premium',trial([]).generate,score);
    assert.equal(r.attempts,1);
  }
});
test('preserve first success if a retry fails, never retry a failed first call',async()=>{
  const generate=async(model:string)=>{if(model!==ids[0])throw Error('failed');return {model,imageUrl:'ok'}};
  const result=await bestSwap(ids,'premium',generate,async()=>.2);
  assert.equal(result.winner.imageUrl,'ok');
  assert.equal(result.attempts,2);
  await assert.rejects(bestSwap(ids.slice(1),'premium',generate,async()=>.2));
});
test('only available GPT editors can receive a mask',()=>{
  assert.deepEqual(swapPlan(ids[1],ids.slice(0,3),'balanced',true),ids.slice(1,3));
  assert.deepEqual(swapPlan(ids[1],ids.slice(0,2),'premium',true),[ids[1],ids[1],ids[1]]);
  assert.deepEqual(swapPlan(ids[0],[],'balanced',false),[ids[0]]);
  assert.deepEqual(swapPlan(ids[0],[],'economy',true),[]);
});
test('reject degenerate landmark geometry',()=>{
  assert.throws(()=>faceTransform(Array(5).fill([0,0])));
});

test('a rejected crop can use the remaining attempts but never extends the limit',async()=>{
  const {InvalidSwapFrame}=await import('./swapFraming');
  const calls:string[]=[];
  const generate=async(model:string)=>{
    calls.push(model);
    if(model===ids[0])throw new InvalidSwapFrame('wrong scale');
    return {model,imageUrl:'aligned'};
  };
  const result=await bestSwap(ids,'balanced',generate,async()=>.25);
  assert.equal(result.winner.imageUrl,'aligned');
  assert.deepEqual(calls,ids.slice(0,2));
  calls.length=0;
  await assert.rejects(bestSwap(ids,'economy',generate,async()=>.1),InvalidSwapFrame);
  await assert.rejects(bestSwap(ids,'balanced',generate),InvalidSwapFrame);
  assert.deepEqual(calls,[ids[0],ids[0]]);
});
test('all candidates rejected leaves no invalid image to save',async()=>{
  const {InvalidSwapFrame}=await import('./swapFraming');
  let count=0;
  await assert.rejects(bestSwap(ids,'premium',async()=>{
    count++;
    throw new InvalidSwapFrame('missing face');
  },async()=>.25),InvalidSwapFrame);
  assert.equal(count,3);
});
test('Balanced starts with Flare for one reference without adding a third edit',()=>{
  assert.deepEqual(swapPlan(ids[0],ids,'balanced',false,1),[ids[1],ids[0]]);
  for(const n of [2,3])assert.deepEqual(swapPlan(ids[0],ids,'balanced',false,n),ids.slice(0,2));
  assert.deepEqual(swapPlan(ids[0],ids,'economy',false,1),[ids[0]]);
  assert.deepEqual(swapPlan(ids[0],ids,'premium',false,1),ids.slice(0,3));
  assert.deepEqual(swapPlan(ids[1],ids,'balanced',true,1),ids.slice(1,3));
  assert.deepEqual(swapPlan(ids[0],[ids[2]],'balanced',false,1),[ids[0],ids[2]]);
});

test('only a weak single-photo Balanced result triggers the guided Nano retry',async()=>{
  const plan=swapPlan(ids[0],ids,'balanced',false,1);
  for(const first of [.36,.68]){
    const calls:boolean[]=[];
    const result=await bestSwap(plan,'balanced',async (id,attempt)=>{
      calls.push(useGuidedRetry(id,'balanced',attempt,1));
      return {model:id,imageUrl:String(attempt)};
    },async url=>url==='1'?first:.5);
    assert.deepEqual(calls,first<retryBelow?[false,true]:[false]);
    assert.equal(result.winner.model,first<retryBelow?ids[0]:ids[1]);
  }
  assert.equal(useGuidedRetry(ids[0],'premium',2,1),false);
  assert.equal(useGuidedRetry(ids[1],'balanced',2,1),false);
  assert.equal(useGuidedRetry(ids[0],'balanced',1,1),false);
  assert.equal(useGuidedRetry(ids[0],'balanced',2,3),false);
});
