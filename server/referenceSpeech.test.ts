import { SPOKEN_CLONE_MODELS } from '../shared/voiceCloningModels';
import { VOICE_CLONING_CATALOG } from '../shared/voiceCloningCatalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildReferenceSpeechInput, renderReferenceSpeech } from './referenceSpeech';

test('each restored Wiro model receives the selected reference and model-specific inputs',()=>{
 for(const id of ['openmoss/moss-tts-v1-5','k2-fsa/omnivoice','resemble-ai/chatterbox-multilingual','openbmb/voxcpm2','fishaudio/s2-pro']){
  const request=buildReferenceSpeechInput('wiro-voice:'+id,'أهلين',{reference:'https://example.com/voice.wav',referenceText:'مرحبا',speed:.9});
  assert.equal(request.model,id);assert.equal(request.input.inputAudio,'https://example.com/voice.wav');
  assert.match(String(request.input.prompt),/أهلين/);
  if(id.includes('chatterbox'))assert.equal(request.input.language,'ar');
  if(id==='k2-fsa/omnivoice')assert.equal(request.input.referenceText,'مرحبا');
 }
});
test('Qwen preset requests use the published voice property',()=>{
 const request=buildReferenceSpeechInput('qwen-tts','Hello',{voiceId:'Ryan'});
 assert.deepEqual(request.input,{text:'Hello',voice:'Ryan',language:'auto'});
});
test('missing Fish transcript fails before sending any provider request',async()=>{
 let requests=0;
 await assert.rejects(()=>renderReferenceSpeech('wiro-voice:fishaudio/s2-pro','Hello',{reference:'https://example.com/voice.wav'},{env:{WIRO_API_KEY:'fixture'},fetchImpl:async()=>{requests++;return Response.json({});}}),/transcript/i);
 assert.equal(requests,0);
});
test('F5 is sent to Fal and legacy aliases never select an ElevenLabs speaker',()=>{
 const request=buildReferenceSpeechInput('elevenlabs:f5-tts','Hello',{reference:'https://example.com/a.wav'});
 assert.equal(request.provider,'Fal');assert.equal(request.model,'fal-ai/f5-tts');
 assert.equal(request.input.ref_audio_url,'https://example.com/a.wav');
 assert.equal(request.input.model_type,'F5-TTS');
 assert.throws(()=>buildReferenceSpeechInput('elevenlabs:playht','Hello',{}),/PlayHT/);
});
test('Fal Arabic reference models use their published input contracts',()=>{
 const zonos=buildReferenceSpeechInput('fal:zonos2','مرحبا',{reference:'https://example.com/a.wav'});
 assert.equal(zonos.provider,'Fal');
 assert.equal(zonos.model,'fal-ai/zonos2');
 assert.deepEqual(zonos.input,{reference_audio_url:'https://example.com/a.wav',text:'مرحبا'});
 const chatter=buildReferenceSpeechInput('fal:chatterbox-multilingual','مرحبا',{reference:'https://example.com/a.wav'});
 assert.equal(chatter.model,'fal-ai/chatterbox/text-to-speech/multilingual');
 assert.equal(chatter.input.audio_url,'https://example.com/a.wav');
 assert.equal(chatter.input.custom_audio_language,'arabic');
});
test('Fal nested audio outputs are normalized to a playable URL',async()=>{
 const result=await renderReferenceSpeech('fal:zonos2','مرحبا',{reference:'https://example.com/a.wav'},{env:{FAL_KEY:'fixture'},fetchImpl:async()=>Response.json({audio:{url:'https://fal.example/out.wav'}})});
 assert.equal(result,'https://fal.example/out.wav');
});
test('Wiro waits for successful completion and never accepts early output or failed tasks',async()=>{
 const requests:any[]=[];let polls=0;
 const fetchImpl:typeof fetch=async(url,init)=>{
  requests.push({url:String(url),init});
  if(String(url).includes('/Run/'))return Response.json({result:true,taskid:'task-fixture'});
  polls++;
  return Response.json({result:true,tasklist:[polls===1?{status:'task_processing',outputs:[{url:'https://example.com/early.wav'}]}:{status:'task_postprocess_end',pexit:0,outputs:[{url:'https://example.com/done.wav'}]}]});
 };
 const result=await renderReferenceSpeech('wiro-voice:openbmb/voxcpm2','Hello',{reference:'https://example.com/input.wav'},{env:{WIRO_API_KEY:'key',WIRO_API_SECRET:'secret'},fetchImpl,pollMs:0});
 assert.equal(result,'https://example.com/done.wav');assert.equal(polls,2);
 assert.match(requests[0].url,/\/Run\/openbmb\/voxcpm2$/);
 assert.equal(requests[0].init.body.get('inputAudio'),'https://example.com/input.wav');
 assert.equal(requests[0].init.headers['Content-Type'],undefined);
});
test('WaveSpeed uploads data audio then uses only the chosen model and canonical polling URL',async()=>{
 const urls:string[]=[];let payload:any;
 const fetchImpl:typeof fetch=async(url,init)=>{
  urls.push(String(url));
  if(String(url).includes('/media/upload/binary'))return Response.json({data:{download_url:'https://cdn.wavespeed.ai/ref.wav'}});
  if(String(url).includes('/voice-clone')){payload=JSON.parse(String(init?.body));return Response.json({code:200,data:{id:'prediction',urls:{get:'https://untrusted.invalid/leak'}}});}
  return Response.json({code:200,data:{status:'completed',outputs:['https://cdn.wavespeed.ai/out.wav']}});
 };
 const result=await renderReferenceSpeech('wavespeed:qwen3-clone','Hello',{reference:'data:audio/wav;base64,'+Buffer.alloc(120).toString('base64'),referenceText:'Source words'},{env:{WAVESPEED_API_KEY:'key'},fetchImpl,pollMs:0});
 assert.equal(result,'https://cdn.wavespeed.ai/out.wav');
 assert.equal(payload.audio,'https://cdn.wavespeed.ai/ref.wav');assert.equal(payload.reference_text,'Source words');
 assert.deepEqual(urls,['https://api.wavespeed.ai/api/v3/media/upload/binary','https://api.wavespeed.ai/api/v3/wavespeed-ai/qwen3-tts/voice-clone','https://api.wavespeed.ai/api/v3/predictions/prediction/result']);
});
test('a terminal provider failure is surfaced without retry or fallback',async()=>{
 let calls=0;
 await assert.rejects(()=>renderReferenceSpeech('wavespeed:omnivoice','Hello',{reference:'https://example.com/a.wav'},{env:{WAVESPEED_API_KEY:'key'},pollMs:0,fetchImpl:async()=>{calls++;return Response.json({code:200,data:{status:'failed',error:'Reference too short'}});}}),/Reference too short/);
 assert.equal(calls,1);
});

test('every selectable spoken clone is connected and every reference goes to its declared model',()=>{
 const ids = new Set(SPOKEN_CLONE_MODELS.map(model=>model.id));
 assert.equal(ids.size, SPOKEN_CLONE_MODELS.length);
 assert.deepEqual(VOICE_CLONING_CATALOG.filter(m=>['reference','enrollment'].includes(m.kind)),SPOKEN_CLONE_MODELS);
 const reference='https://example.com/sample.wav';
 for(const model of SPOKEN_CLONE_MODELS) {
  if(model.kind==='enrollment'){
   assert.ok(['elevenlabs','grok-tts','minimax-clone','fal:minimax-clone'].includes(model.id));
   continue;
  }
  assert.equal(model.kind,'reference');
  assert.throws(()=>buildReferenceSpeechInput(model.id,'Hello',{}),/recording/);
  if(model.transcriptRequired)assert.throws(()=>buildReferenceSpeechInput(model.id,'Hello',{reference}),/transcript/);
  const request=buildReferenceSpeechInput(model.id,'Hello',{reference,referenceText:'My sample'});
  assert.equal(request.model,model.model);
  assert.equal(request.provider,model.provider);
  assert.ok(JSON.stringify(request.input).includes(reference),model.id);
  if(model.transcriptRequired)assert.ok(JSON.stringify(request.input).includes('My sample'),model.id);
 }
});

test('fal reference models use the exact endpoint payload including speaker roles and variants',()=>{
 const reference='https://example.com/sample.wav';
 const build=(model:string)=>buildReferenceSpeechInput('fal:'+model,'Hello',{reference,referenceText:'Sample'}).input;
 for(const model of ['chatterbox','chatterbox-turbo','chatterbox-hd'])assert.deepEqual(build(model),{audio_url:reference,text:'Hello'});
 for(const model of ['tada-3b','tada-1b'])assert.deepEqual(build(model),{audio_url:reference,prompt:'Hello',transcript:'Sample'});
 for(const model of ['vibevoice','vibevoice-7b'])assert.deepEqual(build(model),{script:'Speaker 0: Hello',speakers:[{audio_url:reference}]});
 assert.deepEqual(build('index-tts-2'),{audio_url:reference,prompt:'Hello'});
 assert.equal(build('e2-tts').model_type,'E2-TTS');
 assert.equal(build('f5-tts').model_type,'F5-TTS');
});

test('Qwen renders using the speaker embedding from the same size, never a preset',async()=>{
 for(const size of ['1.7b','0.6b']){
  const urls:string[]=[];
  const reference='https://example.com/reference.wav', embedding='https://fal.example/speaker';
  const result=await renderReferenceSpeech('fal:qwen-'+size,'Hello',{reference,referenceText:'Sample'},{
   env:{FAL_KEY:'test'},fetchImpl:async (url,init)=>{
    urls.push(String(url));
    const data=JSON.parse(String(init?.body));
    if(urls.length===1){
     assert.deepEqual(data,{audio_url:reference,reference_text:'Sample'});
     return Response.json({speaker_embedding:{url:embedding}});
    }
    assert.deepEqual(data,{text:'Hello',reference_text:'Sample',speaker_voice_embedding_file_url:embedding});
    return Response.json({audio:{url:'https://fal.example/output.wav'}});
   },
  });
  assert.equal(result,'https://fal.example/output.wav');
  assert.deepEqual(urls,['clone-voice','text-to-speech'].map(stage=>'https://fal.run/fal-ai/qwen-3-tts/'+stage+'/'+size));
 }
 let calls=0;
 await assert.rejects(renderReferenceSpeech('fal:qwen-1.7b','Hello',{reference:'https://example.com/audio.wav'},{
  env:{FAL_KEY:'test'},fetchImpl:async()=>{calls++;return Response.json({});}
 }),/embedding/);
 assert.equal(calls,1);
});

test('Wiro adapters use the correct speaker, text and transcription fields',()=>{
 const reference='https://example.com/reference.wav';
 const build=(model:string)=>buildReferenceSpeechInput('wiro-voice:'+model,'Hello',{reference,referenceText:'Sample'}).input;
 assert.deepEqual(build('openmoss/moss-ttsd'),{dialogue:'[S1] Hello',inputAudio1:reference,inputText1:'Sample'});
 assert.equal(build('openbmb/voxcpm').referencePrompt,'Sample');
 assert.deepEqual(build('openmoss/moss-tts-realtime'),{text:'Hello',inputAudio:reference});
 assert.equal(build('humeai/tada-3b-ml').referenceText,'Sample');
 assert.equal(build('wiro/voice-clone').language,'en');
 assert.equal(build('nineninesix/kani-tts-2-en').languageTag,'en_us');
 assert.equal(build('resemble-ai/chatterbox-turbo').inputAudio,reference);
});

test('Seed Audio uploads reference audio before sending the audios array to WaveSpeed',async()=>{
 const urls:string[]=[];
 const result=await renderReferenceSpeech('wavespeed:seed-audio','Hello',{reference:'data:audio/wav;base64,'+Buffer.alloc(120).toString('base64')},{
   env:{WAVESPEED_API_KEY:'test'},fetchImpl:async (url,init)=>{
    urls.push(String(url));
    if(urls.length===1)return Response.json({data:{download_url:'https://cdn.wavespeed.ai/sample.wav'}});
    const data=JSON.parse(String(init?.body));
    assert.deepEqual(data.audios,['https://cdn.wavespeed.ai/sample.wav']);
    assert.equal(data.prompt,'Hello');
    return Response.json({data:{status:'completed',outputs:['https://cdn.wavespeed.ai/audio.mp3']}});
   },
 });
 assert.equal(result,'https://cdn.wavespeed.ai/audio.mp3');
 assert.equal(urls[1],'https://api.wavespeed.ai/api/v3/bytedance/seed-audio-1.0');
});
