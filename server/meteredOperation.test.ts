import test from 'node:test';
import assert from 'node:assert/strict';
import {runMeteredOutput} from './meteredOperation';
import {speechQuote} from './creditPricing';
import {quoteCredits} from './studioBilling';

const quote=speechQuote('test','hello');
function fixture(fail=''){
  const log:string[]=[];
  const reserve=async()=>{
    log.push('reserve');
    if(fail==='reserve')throw Error('budget');
    return {id:'one',reservedCredits:quote.credits,persisted:true};
  };
  const finish=async(_:unknown,{ok}:{ok:boolean})=>{
    log.push(ok?'charge':'release');
    if(fail==='finish')throw Error('ledger');
  };
  const run=(value='audio',q=quote)=>runMeteredOutput({reserve,finish},q,async()=>{
    log.push('work');
    if(fail==='provider')throw Error('failed');
    return value;
  },Boolean);
  return {log,run};
}
test('batch items settle independently',async()=>{
  const {run,log}=fixture();
  assert.equal(await run(),'audio');
  await assert.rejects(run(''));
  assert.deepEqual(log,['reserve','work','charge','reserve','work','release']);
});
test('provider failure releases once',async()=>{
  const {run,log}=fixture('provider');
  await assert.rejects(run());
  assert.deepEqual(log,['reserve','work','release']);
});
test('unknown rate and insufficient balance prevent dispatch',async()=>{
  const {run,log}=fixture('reserve');
  await assert.rejects(run('audio',{...quote,quoteSource:'configured-fallback'}));
  await assert.rejects(run());
  assert.deepEqual(log,['reserve']);
});
test('failed settlement never triggers a contradictory release',async()=>{
  const {run,log}=fixture('finish');
  await assert.rejects(run());
  assert.deepEqual(log,['reserve','work','charge']);
});
test('speech scales with length and Flare uses premium pricing',()=>{
  assert.ok(speechQuote('test','a'.repeat(2000)).providerCostUsd>quote.providerCostUsd);
  assert.equal(quoteCredits('image',1,1,'openai:gpt-image-2.6-flare'),160);
});
