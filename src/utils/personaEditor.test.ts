import test from 'node:test';
import assert from 'node:assert/strict';
import type { Persona } from '../types';
import { initialPersonaEditor } from './personaEditor';

const edit = (fields: Partial<Persona>) => initialPersonaEditor(fields as Persona, '{"name":"unrelated","studioStep":2}', 4);

test('new drafts recover content fields and stay within available steps', () => {
  const draft = initialPersonaEditor(null, JSON.stringify({studioStep:12, audienceType:'artists', contentGoals:'tutorials'}), 4);
  assert.equal(draft.studioStep,3);
  assert.equal(draft.audienceType,'artists');
  assert.equal(draft.contentGoals,'tutorials');
  assert.equal(initialPersonaEditor(null,'{',4).name,'');
  assert.equal(initialPersonaEditor(null,'{"name":123}',4).name,'');
});

test('saved personas never inherit local draft values or default voice IDs', () => {
  const state = edit({personalityTraits:['A','B'],voiceLikeness:0});
  assert.equal(state.name,'');
  assert.equal(state.studioStep,0);
  assert.equal(state.selectedVoiceId,'');
  assert.equal(state.voiceLikeness,0);
  assert.equal(state.personalityTraits,'A, B');
});

test('legacy primary photos stay approved, explicit review requirements survive and references stay outside generations', () => {
  const photos = {referenceImage:'a', avatar:'a', additionalReferenceImages:['b','a']};
  const state = edit({...photos,visualLibrary:[{id:'gen',url:'c'},{id:'copy',url:'a'}] as Persona['visualLibrary']});
  assert.deepEqual(state.referenceImages,['a','b']);
  assert.deepEqual(state.identityDetails.a,{view:'front',approved:true});
  assert.equal(state.identityDetails.b.approved,false);
  assert.deepEqual(state.generationsVault.map(item=>item.id),['gen']);
  assert.equal(edit({...photos,identityReferences:[]}).identityDetails.a.approved,false);
});

test('voice tabs distinguish account voices, samples, and HeyGen', () => {
  const voice = {voiceEngine:'elevenlabs',voiceId:'account-id'};
  assert.equal(edit(voice).voiceTab,'account');
  const clone = edit({...voice,voiceSampleUrl:'sample'});
  assert.equal(clone.voiceTab,'clone');
  assert.equal(clone.audioSampleList[0].base64,'sample');
  assert.equal(edit({voiceEngine:'heygen'}).voiceTab,'heygen');
});
