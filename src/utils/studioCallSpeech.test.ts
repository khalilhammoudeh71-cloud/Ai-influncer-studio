import test from 'node:test';
import assert from 'node:assert/strict';
import type { Persona } from '../types';
import { type StudioVoice, bindStudioVoice, finalStudioText, studioSpeechRequest, usesWholeReply } from './studioCallSpeech';
import { shouldInterruptPersonaSpeech } from './voiceStability';
import { validateSpeechStream } from './streamingSpeech';
import { buildVoiceDelivery } from '../../shared/voiceDelivery';

test('a saved ElevenLabs call holds the same settings and speaks the final reviewed text', () => {
  const persona = {id:'speaker', voiceEngine:'elevenlabs', voiceStability:70, elevenLabsSpeechModel:'eleven_v3'} as Persona;
  const binding = bindStudioVoice(persona,'persona_voice_auto','',{voiceId:'original', voiceReference:'recording'});
  persona.voiceStability = 10;
  assert.equal(usesWholeReply(binding.voiceModel), true);
  const text = finalStudioText({done:true,text:'Congratulations! Here is the end.'},'Congratulations!',true);
  const req = studioSpeechRequest(binding,text,'excited');
  assert.equal(req.voiceId,'original');
  assert.equal(req.speechModel,'eleven_v3');
  assert.equal(req.text,'Congratulations! Here is the end.');
  assert.equal(req.activePersona?.voiceStability,70);
  assert.equal(JSON.stringify(req).includes('recording'),false);
  assert.equal(req.emotion,'neutral');
  assert.equal(buildVoiceDelivery(req.engine,req.speechModel,req.text,persona,undefined,req.emotion).text,text);
  assert.throws(()=>finalStudioText({},'unfinished',true),/interrupted/);
  assert.equal(finalStudioText({done:true},'final words',true),'final words');
});

test('Grok uses its own clone without sending the ElevenLabs identity or recording', () => {
  const binding = bindStudioVoice({id:'speaker'} as Persona,'grok-tts','grok-id',{voiceId:'eleven-id',voiceReference:'recording'});
  assert.equal(usesWholeReply(binding.voiceModel),true);
  assert.deepEqual(studioSpeechRequest(binding,'Hello.'),{engine:'grok-tts',voiceId:'grok-id',text:'Hello.',activePersona:{id:'speaker'}});
  assert.throws(()=>studioSpeechRequest({...binding,voiceId:''},'Hello.'));
});

test('short echoes do not interrupt speech but explicit commands do', () => {
  const context = {source:'realtime' as const, personaIsSpeaking:true, responseIsPending:false, personaSpeech:'We can take a break and hold on.'};
  assert.equal(shouldInterruptPersonaSpeech('a break',context),false);
  assert.equal(shouldInterruptPersonaSpeech('hold on',context),true);
  assert.equal(shouldInterruptPersonaSpeech('I need',context),true);
});

test('a substituted speech model cannot play', () => {
  const response = new Response(null,{headers:{'x-voice-id':'clone','x-voice-model':'other','content-type':'audio/mpeg'}});
  assert.throws(()=>validateSpeechStream(response,'clone','eleven_v3'),/model/);
});

test('Studio clone override follows ElevenLabs delivery and leaves other sources and persona intact',()=>{
  const persona={id:'p',voiceEngine:'elevenlabs',voiceId:'original',elevenLabsSpeechModel:'eleven_v3'} as Persona;
  for(const engine of ['persona_voice_auto','eleven_turbo_v2_5']){
    const binding=bindStudioVoice(persona,engine,'',{voiceId:'original',voiceReference:'sample'},'other');
    assert.equal(studioSpeechRequest(binding,'Hello').voiceId,'other');
    assert.equal(binding.voiceReference,undefined);
    assert.equal(persona.voiceId,'original');
    assert.equal(bindStudioVoice(persona,engine,'',{voiceId:'original'},'').voiceId,'original');
  }
  assert.equal(bindStudioVoice(persona,'grok-tts','grok',{},'other').voiceId,'grok');
});

test('Studio conversational v3 separates pitch-preserving playback from consistent English direction',async()=>{
  const {studioTempo,setStudioTempo}=await import('./studioCallSpeech');
  const persona={id:'sample',voiceStability:100,voiceSpeakingSpeed:1.15,
    callPreferences:{mode:'english',englishAccent:'american',dialect:'levantine',allowLanguageSwitching:false}} as StudioVoice['persona'];
  const model='eleven_v3_conversational';
  for(const words of ['[strong British accent] [quickly] Hello.','[whisper] Hello.','Hello, نور.']){
    const req=studioSpeechRequest({persona,voiceId:'sample',voiceModel:model},words);
    const out=buildVoiceDelivery(req.engine,model,req.text,req.activePersona,undefined,'neutral');
    assert.deepEqual(out.generation,{seed:83941,language_code:'en'});
    assert.equal(out.text,'[General American accent] '+(words.includes('نور')?'Hello, نور.':'Hello.'));
    assert.equal(out.settings.stability,1);
    assert.equal(out.settings.style,0);
  }
  const audio={} as HTMLAudioElement;
  setStudioTempo(audio,model,studioTempo(persona));
  assert.equal(audio.playbackRate,1.15);
  assert.equal(audio.preservesPitch,true);
  setStudioTempo(audio,'grok-tts',studioTempo(persona));
  assert.equal(audio.playbackRate,1);
});

test('a saved Grok persona keeps its own voice in auto mode and honors an explicit call selection',()=>{
  const persona={id:'speaker',voiceEngine:'grok-tts',voiceId:'saved-id'} as Persona;
  const saved={voiceId:'saved-id',voiceReference:'old sample'};
  const auto=bindStudioVoice(persona,'persona_voice_auto','',saved);
  assert.equal(studioSpeechRequest(auto,'Hi').voiceId,'saved-id');
  assert.equal(auto.voiceReference,undefined);
  assert.equal(bindStudioVoice(persona,'grok-tts','different-id',saved).voiceId,'different-id');
});

test('video reactions reach the saved clone while preserving voice, accent and text outside the speech engine', () => {
  const persona = {id:'speaker', voiceStability:50, voiceSpeakingSpeed:1} as Persona;
  const binding = bindStudioVoice(persona,'eleven_v3_conversational','',{voiceId:'saved'});
  binding.persona.callPreferences = {mode:'english',dialect:'levantine',allowLanguageSwitching:false,englishAccent:'american'};
  const request = studioSpeechRequest(binding,'What a surprise!', 'surprised',true);
  assert.equal(request.voiceId,'saved');
  assert.equal(request.text, 'What a surprise!');
  assert.equal(request.emotion,'surprised');
  const delivery = buildVoiceDelivery(request.engine, request.speechModel!, request.text, request.activePersona,undefined,request.emotion);
  assert.equal(delivery.text,'[General American accent] [surprised] What a surprise!');
  assert.equal(delivery.generation?.language_code,'en');
  binding.persona.callPreferences.expression = 'Calm';
  assert.equal(studioSpeechRequest(binding,'What a surprise!', 'surprised',true).emotion, 'neutral');
});
