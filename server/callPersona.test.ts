import assert from 'node:assert/strict';
import test from 'node:test';
import {callPersona, callPersonaFields} from './callPersona';

test('the dial query excludes the gallery, portrait and audio sample payloads',()=>{
  for(const key of ['avatar','referenceImage','alternateReferenceImage','additionalReferenceImages','audioSamples','voiceSampleUrl','faceDescriptor']) {
    assert.ok(!(key in callPersonaFields),key);
  }
  for(const key of ['clientId','name','bio','voiceId','voiceEngine','personalityTraits','tone','companionType','updatedAt']) {
    assert.ok(key in callPersonaFields,key);
  }
});

test('call personality and delivery are preserved only for a matching binding',()=>{
  const row={clientId:'owned',name:'Test',voiceEngine:'elevenlabs',voiceId:'chosen',personalityTraits:'["Playful"]',
    bio:'bio',companionType:null,updatedAt:new Date(0)};
  const binding={voiceId:'chosen',voiceEngine:'elevenlabs',settings:{voicePrompt:'soft',voiceId:'wrong',name:'wrong'}};
  const read=(b:unknown)=>callPersona(row as any,JSON.stringify(b)) as any;
  const current=read(binding);
  assert.equal(current.id,'owned');
  assert.equal(current.name,'Test');
  assert.equal(current.voiceId,'chosen');
  assert.equal(current.voicePrompt,'soft');
  assert.deepEqual(current.voiceBinding,binding);
  assert.deepEqual(current.personalityTraits,['Playful']);
  assert.equal(current.companionType,'intimate');
  assert.equal(read({...binding,voiceId:'another'}).voicePrompt,undefined);
  assert.equal(read({...binding,voiceEngine:'another'}).voiceBinding,undefined);
  assert.equal(read(null).voiceId,'chosen');
});
