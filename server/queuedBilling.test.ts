import assert from 'node:assert/strict';
import test from 'node:test';
import {claimPaidJob,type FinishJob} from './jobHold';
import {unitQuote,requiresUsageTracking} from './toolPricing';
import {ModelVoiceClones} from './modelVoiceClones';
import {VoicePreviewJobs} from './voicePreviewJobs';

const hold={id:'reserved',reservedCredits:12,persisted:true};
function fixture(){
  const records=new Map<string,any>();
  const store={
    get:async(o:string,k:string)=>records.get(o+k),
    put:async(o:string,k:string,v:any)=>{records.set(o+k,structuredClone(v));},
    claim:async(o:string,k:string,v:any)=>{
      if(records.has(o+k))return false;
      records.set(o+k,structuredClone(v));return true;
    }
  };
  let status='processing',submits=0,reserves=0;
  const settled:boolean[]=[];
  const finish:FinishJob=async(r,{ok})=>{assert.deepEqual(r,hold);settled.push(ok);};
  const send:typeof fetch=async(_url,init)=>{
    if(init?.method==='POST')submits++;
    if(status==='offline')throw Error('offline');
    return Response.json({code:200,data:{id:'fixture',status,outputs:[{url:'https://example.com/audio.wav',vocal_id:'fixture'}]}});
  };
  const env={WAVESPEED_API_KEY:'fixture'};
  return {clone:new ModelVoiceClones(store,env,send,finish),preview:new VoicePreviewJobs(store,env,send,finish),
    reserve:async()=>{reserves++;return hold;},counts:()=>[submits,reserves],settled,set:(v:string)=>{status=v;}};
}
const preview={engine:'wavespeed:zonos2',text:'test',voiceReference:'https://example.com/a.wav'};
test('one reservation for repeated preview, release only on confirmed failure',async()=>{
  const f=fixture();
  const first=await f.preview.start('u',preview,f.reserve);
  await f.preview.start('u',preview,f.reserve);
  assert.deepEqual(f.counts(),[1,1]);
  f.set('offline');
  await assert.rejects(f.preview.status('u',first.id));
  assert.deepEqual(f.settled,[]);
  f.set('failed');
  await assert.rejects(f.preview.status('u',first.id));
  assert.deepEqual(f.settled,[false]);
});
test('unknown submission retains hold, denied budget prevents dispatch',async()=>{
  const f=fixture();
  await assert.rejects(f.preview.start('u',preview,async()=>{throw Error('budget');}));
  assert.deepEqual(f.counts(),[0,0]);
  f.set('offline');
  await assert.rejects(f.preview.start('u',preview,f.reserve));
  await assert.rejects(f.preview.start('u',preview,f.reserve));
  assert.deepEqual(f.counts(),[1,1]);
  assert.deepEqual(f.settled,[]);
});
test('clone charges only on owner-confirmed ready state',async()=>{
  const f=fixture();
  const input={engine:'mureka-vocal',reference:preview.voiceReference,speakerAuthorized:true};
  const first=await f.clone.create('u',input,f.reserve);
  await f.clone.create('u',input,f.reserve);
  assert.deepEqual(f.counts(),[1,1]);
  assert.equal('hold' in first,false);
  f.set('completed');
  await assert.rejects(f.clone.status('other',first.id));
  assert.deepEqual(f.settled,[]);
  await f.clone.status('u',first.id);
  assert.deepEqual(f.settled,[true]);
});
test('losing concurrent claim releases its own hold',async()=>{
  const log:boolean[]=[];
  assert.equal(await claimPaidJob({id:'a',engine:'b'},async()=>false,async(_,r)=>{log.push(r.ok);},async()=>hold),false);
  assert.deepEqual(log,[false]);
});
test('unpriced or invalid tools never get a default quote',()=>{
  const before=process.env.STUDIO_UNIT_COSTS_USD;
  try{
    for(const v of ['bad','{}','{"abc":0}','{"abc":-1}','{"abc":"1"}']){
      process.env.STUDIO_UNIT_COSTS_USD=v;
      assert.equal(unitQuote('abc','analysis'),undefined);
    }
    process.env.STUDIO_UNIT_COSTS_USD='{"abc":0.15}';
    assert.equal(unitQuote('abc','video')?.providerCostMicrousd,150000);
  }finally{if(before===undefined)delete process.env.STUDIO_UNIT_COSTS_USD;else process.env.STUDIO_UNIT_COSTS_USD=before;}
});
test('unsupported wallet calls guarded without blocking enrollment or preview jobs',()=>{
  for(const p of ['native-voice/grok/session','native-voice/QWEN/session/','native-voice/agent','agent/voice-chat-stream','agent/voice-chat','voice-remixes/123/save','elevenlabs-tools'])assert.ok(requiresUsageTracking('/'+p));
  for(const p of ['native-voice/qwen/enroll','voice-model-clones','voice-preview-jobs','agent/chat'])assert.ok(!requiresUsageTracking('/'+p));
});
