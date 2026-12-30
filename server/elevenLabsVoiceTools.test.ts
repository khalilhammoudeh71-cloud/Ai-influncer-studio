import test from 'node:test';
import assert from 'node:assert/strict';
import {ElevenLabsVoiceTools} from './elevenLabsVoiceTools';
function fixture(timeout=false) {
  const rows=new Map<string,any>(),calls:any[]=[];
  const store={async get(o:string,k:string){return rows.get(o+k);},async put(o:string,k:string,v:any){rows.set(o+k,v);},async claim(o:string,k:string,v:any){if(rows.has(o+k))return false;rows.set(o+k,v);return true;}};
  const service=new ElevenLabsVoiceTools(store,async key=>key==='other'?'other-account':'account',async(url,init)=>{calls.push({url:String(url),init});if(timeout)throw new Error('secret-provider-error');if(String(url).includes('speech-to-speech')||String(url).includes('audio-isolation')||String(url).includes('captcha'))return new Response(new Uint8Array(200),{headers:{'content-type':'audio/mpeg'}});if(String(url).includes('dictionaries'))return Response.json({id:'dictionary',version_id:'version'});return Response.json({voice_id:'professional'});});
  const authorize=async(id:string)=>{if(id==='foreign')throw new Error('denied');};
  return {service,calls,rows,authorize,load:async(refs:string[])=>refs};
}
const audio=`data:audio/wav;base64,${Buffer.alloc(200).toString('base64')}`;
test('multilingual voice conversion sends audio directly and duplicate requests do not charge twice',async()=>{
  const f=fixture(),input={operationId:'op-one',action:'changer',voiceId:'owned',audio:[audio],removeNoise:true};
  const result=await f.service.run('alice','key',input,f.authorize,f.load);
  assert.equal(result.status,'ready');assert.match(result.audioUrl,/^data:audio\/mpeg/);
  assert.equal(f.calls[0].init.body.get('model_id'),'eleven_multilingual_sts_v2');
  assert.equal(f.calls[0].init.body.get('remove_background_noise'),'true');
  assert.equal(f.calls[0].init.body.has('audio'),true);
  await f.service.run('alice','key',input,f.authorize,f.load);assert.equal(f.calls.length,1);
  await assert.rejects(f.service.run('alice','key',{...input,removeNoise:false},f.authorize,f.load),/different inputs/);
});
test('unknown operations stay scoped and are never replayed',async()=>{
  const f=fixture(true),input={operationId:'op-two',action:'isolate',audio:[audio]};
  const result=await f.service.run('alice','key',input,f.authorize,f.load);assert.equal(result.status,'unknown');assert.equal(JSON.stringify(result).includes('secret'),false);
  await f.service.run('alice','key',input,f.authorize,f.load);assert.equal(f.calls.length,1);
  await assert.rejects(f.service.status('bob','key','op-two'),/not found/);
  await assert.rejects(f.service.status('alice','other','op-two'),/not found/);
});
test('professional cloning requires own-voice confirmation and creates an unbound resource',async()=>{
  const f=fixture(),input={operationId:'op-three',action:'pvc-create',name:'My Arabic voice',language:'ar'};
  await assert.rejects(f.service.run('alice','key',input,f.authorize,f.load),/own voice/);assert.equal(f.calls.length,0);
  const result=await f.service.run('alice','key',{...input,ownVoice:true},f.authorize,f.load);assert.equal(result.voiceId,'professional');assert.equal(JSON.parse(f.calls[0].init.body).language,'ar');assert.equal([...f.rows.keys()].some(k=>k.includes('binding:')),false);
});
test('dictionary aliases and IPA are mapped to the official rule contract',async()=>{
  const f=fixture();await f.service.run('alice','key',{operationId:'op-four',action:'dictionary-create',name:'Arabic',rules:[{word:'كيفك',replacement:'كِيفَك',type:'alias'},{word:'word',replacement:'wɜːd',type:'phoneme'}]},f.authorize,f.load);
  const body=JSON.parse(f.calls[0].init.body);assert.equal(body.rules[0].alias,'كِيفَك');assert.equal(body.rules[1].alphabet,'ipa');assert.ok(f.rows.get('aliceeleven-dictionary:dictionary'));
});
test('private voices and arbitrary actions are rejected before contacting provider',async()=>{
  const f=fixture();await assert.rejects(f.service.run('alice','key',{operationId:'op-five',action:'changer',voiceId:'foreign',audio:[audio]},f.authorize,f.load));
  await assert.rejects(f.service.run('alice','key',{operationId:'op-six',action:'arbitrary'},f.authorize,f.load));assert.equal(f.calls.length,0);
});
test('speaker verification challenge stays an audio recording',async()=>{
  const f=fixture();const result=await f.service.read('alice','key','captcha',{voiceId:'owned'},f.authorize);
  assert.match(result.audioUrl,/^data:audio\/mpeg;base64,/);
  await assert.rejects(f.service.read('alice','key','captcha',{voiceId:'foreign'},f.authorize));
  assert.equal(f.calls.length,1);
});
test('an interrupted ownership save recovers without a second provider request',async()=>{
  const rows=new Map<string,any>();let calls=0,fail=true;
  const store={async get(o:string,k:string){return rows.get(o+k);},async claim(o:string,k:string,v:any){if(rows.has(o+k))return false;rows.set(o+k,v);return true;},async put(o:string,k:string,v:any){if(k.startsWith('remix-voice:')&&fail){fail=false;throw new Error('interrupted');}rows.set(o+k,v);}};
  const service=new ElevenLabsVoiceTools(store,async()=> 'account',async()=>{calls++;return Response.json({voice_id:'new_voice'});});
  await assert.rejects(service.run('alice','key',{action:'pvc-create',operationId:'recovery',ownVoice:true,name:'Arabic',language:'ar'},async()=>{},async()=>[]));
  assert.equal((await service.status('alice','key','recovery')).voiceId,'new_voice');
  assert.equal(calls,1);assert.ok([...rows.keys()].some(k=>k.includes('remix-voice:')));
});
test('short recordings get actionable isolation guidance',async()=>{
 const service=new ElevenLabsVoiceTools({claim:async()=>true,get:async()=>null,put:async()=>{}},async()=>'account',
 async()=>Response.json({detail:{message:'Audio duration is 3.48 seconds, which is below the minimum of 4.6 seconds.'}},{status:400}));
 const result=await service.run('owner','key',{operationId:'short',action:'isolate',audio:['ref']},async()=>{},async()=>[audio]);
 assert.equal(result.status,'failed');assert.match(result.message,/5 seconds/);
});

test('enhancement diarizes isolated audio, keeps only timing and never re-bills a repeated operation', async () => {
  const {rows, authorize, load} = fixture();
  const paths: string[] = [];
  const bytes = new Uint8Array(600).fill(42);
  const service = new ElevenLabsVoiceTools({
    async get(owner,key) { return rows.get(owner+key); },
    async put(owner,key,value) { rows.set(owner+key,value); },
    async claim(owner,key,value) { if (rows.has(owner+key)) return false; rows.set(owner+key,value); return true; },
  }, async () => 'account', async (url, request) => {
    paths.push(new URL(String(url)).pathname);
    if (paths.length === 1) return new Response(bytes, {headers:{'Content-Type':'audio/mpeg'}});
    const form = request!.body as FormData;
    assert.equal(form.get('model_id'), 'scribe_v2');
    assert.equal(form.get('diarize'), 'true');
    assert.equal(form.get('timestamps_granularity'), 'word');
    assert.deepEqual(new Uint8Array(await (form.get('file') as Blob).arrayBuffer()), bytes);
    return Response.json({words:[{type:'word',text:'private',start:1,end:2,speaker_id:'speaker_0'}]});
  });
  const input = {operationId:'enhance', action:'enhance', detectSpeakers:true, audio:[audio]};
  const result = await service.run('owner','key',input,authorize,load);
  assert.deepEqual(result.speakers, [{seconds:1,ranges:[{start:1,end:2}]}]);
  assert.equal(JSON.stringify([...rows.values()]).includes('private'), false);
  assert.deepEqual(await service.run('owner','key',input,authorize,load), result);
  assert.deepEqual(paths, ['/v1/audio-isolation','/v1/speech-to-text']);
  await assert.rejects(service.status('another','key',input.operationId), /not found/);
});

test('preserve the cleaned track and disclose missing speaker detection when Scribe is unavailable', async () => {
  const f = fixture();
  const result = await f.service.run('owner','key',{action:'enhance',operationId:'partial',audio:[audio],detectSpeakers:true},f.authorize,f.load);
  assert.equal(result.status, 'ready');
  assert.deepEqual(result.speakers, []);
  assert.match(result.audioUrl, /^data:audio/);
  assert.match(result.message, /includes all voices/);
  const service = new ElevenLabsVoiceTools({claim:async()=>true,get:async()=>null,put:async()=>{}},async()=> 'account',
    async url => String(url).endsWith('speech-to-text') ? new Response('private upstream details',{status:403})
      : new Response(new Uint8Array(200),{headers:{'Content-Type':'audio/mpeg'}}));
  const fallback = await service.run('owner','key',{action:'enhance',operationId:'denied',audio:[audio],detectSpeakers:true},f.authorize,f.load);
  assert.equal(fallback.status, 'ready');
  assert.match(fallback.message,/Speaker detection failed/);
  assert.doesNotMatch(fallback.message,/private upstream/);
});

test('large results use private workspace references, with no transcription if disabled', async () => {
  let requests = 0;
  const service = new ElevenLabsVoiceTools({
    claim:async()=>true, get:async()=>null, put:async()=>{},
    async saveAudio(owner, bytes, mime) {
      assert.equal(owner, 'member');
      assert.equal(bytes.length, 2600000);
      assert.equal(mime, 'audio/mpeg');
      return 'supabase-media://member/audio/track.mp3';
    },
  }, async()=> 'account', async () => {
    requests++;
    return new Response(new Uint8Array(2600000), {headers:{'Content-Type':'audio/mpeg'}});
  });
  const f = fixture();
  const result = await service.run('member','key',{action:'enhance',operationId:'large',audio:[audio],detectSpeakers:false},f.authorize,f.load);
  assert.equal(requests,1);
  assert.equal(result.audioUrl,'supabase-media://member/audio/track.mp3');
  assert.equal(result.speakers,undefined);
});
