import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderSequence} from './creativeMedia';

test('resume after failure retains the first photo as reference without redoing it',async()=>{
  const prompts=['morning','lunch','dinner'];
  let results:string[]=[];
  const publish=(urls:string[])=>{results=urls};
  await assert.rejects(renderSequence(prompts,[],()=>false,async i=>{
    if(i===1)throw Error('provider unavailable');
    return 'first';
  },publish));
  assert.deepEqual(results,['first']);
  const calls:number[]=[];
  await renderSequence(prompts,results,()=>false,async(i,anchor)=>{
    calls.push(i);assert.equal(anchor,'first');return prompts[i];
  },publish);
  assert.deepEqual(calls,[1,2]);assert.deepEqual(results,['first','lunch','dinner']);
});
test('stopping prevents subsequent jobs',async()=>{
  let stopped=false;
  const result=await renderSequence(['a','b'],[],()=>stopped,async()=>{stopped=true;return 'a'},()=>{});
  assert.deepEqual(result,['a']);
});
