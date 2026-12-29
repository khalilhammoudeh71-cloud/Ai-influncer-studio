import test from 'node:test';
import assert from 'node:assert/strict';
import {readSavedJob} from './mediaJobRecovery';

test('resume reads of the same job after sleep and transient service errors', async () => {
  const failures = [new TypeError('Failed to fetch'), {name:'TimeoutError'}, {status:503}];
  const waits:number[]=[];
  const job = await readSavedJob(async()=>{
    if (failures.length) throw failures.shift();
    return 'original';
  },Date.now()+60000, async ms=>{ waits.push(ms); });
  assert.equal(job,'original');
  assert.deepEqual(waits,[1000,2000,4000]);
});

test('stop at definitive errors and respect the deadline', async () => {
  for(const e of [{status:403,message:'fetch'}, {job:{status:'failed'}, message:'network'}]){
    await assert.rejects(readSavedJob(async()=>{throw e;},Date.now()+60000,async()=>assert.fail()),err=>err===e);
  }
  await assert.rejects(readSavedJob(async()=>{throw Error('network');},0),/saved job/);
});
