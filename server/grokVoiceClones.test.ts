import test from 'node:test';
import assert from 'node:assert/strict';
import type { CloneResult } from '../shared/personaVoiceLifecycle';
import { GrokVoiceClones } from './grokVoiceClones';
import { voiceCloningModel, voiceSamplePolicy } from '../shared/voiceCloningModels';
import { VOICE_CLONING_CATALOG } from '../shared/voiceCloningCatalog';

function fixture(request: typeof fetch) {
  const map = new Map<string, CloneResult>();
  return new GrokVoiceClones({
    get: async (owner,k) => map.get(owner+k),
    claim: async (owner,k,value) => {
      if (map.has(owner+k)) return false;
      map.set(owner+k,value);
      return true;
    },
    put: async (owner,k,value) => {map.set(owner+k,value);},
    replace: async (owner,k,prior,next) => {
      if (map.get(owner+k) !== prior) return false;
      map.set(owner+k,next);
      return true;
    }
  }, request);
}

const wav = Buffer.alloc(48044);
wav.write('RIFF'); wav.writeUInt32LE(wav.length-8,4); wav.write('WAVEfmt ',8); wav.writeUInt32LE(16,16);
wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22); wav.writeUInt32LE(24000,24); wav.writeUInt32LE(48000,28);
wav.writeUInt16LE(2,32); wav.writeUInt16LE(16,34); wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
const sample = {speakerAuthorized:true,name:'Test',reference:'data:audio/wav;base64,'+wav.toString('base64')};
const bill = (create:()=>Promise<string>)=>create();

test('Grok is a single connected enrollment option',()=>{
  const model = voiceCloningModel('grok-tts')!;
  assert.equal(model.kind,'enrollment');
  assert.equal(voiceSamplePolicy(model).files,1);
  assert.equal(voiceSamplePolicy(model).seconds,120);
  assert.deepEqual(VOICE_CLONING_CATALOG.filter(item=>item.provider==='xAI'),[model]);
});

test('consent and valid audio are required before billing or contacting Grok',async()=>{
  let calls=0;
  const service=fixture(async()=>{calls++;throw new Error();});
  for (const override of [{speakerAuthorized:false},{reference:'data:audio/wav;base64,AAA='},{name:''}]) {
    await assert.rejects(service.create('owner','key',{...sample,...override}, create=>{calls++;return create();}));
  }
  assert.equal(calls,0);
});

test('Grok upload is deduplicated and requires exact team verification to become ready',async()=>{
  let posts=0,ready=false;
  const service=fixture(async(url,init)=>{
    if(init?.method==='POST'){
      posts++;
      assert.equal(String(url),'https://api.grok.com/v1/custom-voices');
      const form=init.body as FormData;
      assert.equal(form.get('name'),'Test');
      assert.equal((form.get('file') as Blob).size,wav.length);
      return Response.json({voice_id:'grok-test'},{status:201});
    }
    assert.match(String(url),/custom-voices\/grok-test$/);
    return Response.json({voice_id:ready?'grok-test':'wrong'});
  });
  const [first]=await Promise.all([service.create('a','key',sample,bill),service.create('a','key',sample,bill)]);
  assert.equal(first.status,'processing');
  assert.equal(first.voiceId,undefined);
  await assert.rejects(service.status('b','key',first.id),/unavailable/);
  ready=true;
  const result=await service.create('a','key',sample,bill);
  assert.equal(result.status,'ready');
  assert.equal(result.engine,'grok-tts');
  assert.equal(result.voiceId,'grok-test');
  assert.equal(posts,1);
});

test('a denied upload can be retried explicitly, an uncertain upload never resubmits',async()=>{
  let calls=0;
  const service=fixture(async()=>{
    if(++calls===1)return new Response(null,{status:403});
    throw new Error('lost response');
  });
  const denied=await service.create('a','key',sample,bill);
  assert.equal(denied.status,'failed');
  assert.match(denied.message!,/Enterprise/);
  await service.create('a','key',sample,bill);
  assert.equal(calls,1);
  for(let i=0;i<2;i++) assert.equal((await service.create('a','key',{...sample,retryRejected:true},bill)).status,'unknown');
  assert.equal(calls,2);
});
