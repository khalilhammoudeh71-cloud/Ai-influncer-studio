import test from 'node:test';
import assert from 'node:assert/strict';
import { storySubject } from './storySubject';
const person = {id:'person',name:'Alex',avatar:'portrait',referenceImage:'face',faceDescriptor:'eyes'} as any;
test('empty scenes drop every identity source',()=>{
 for(const prompt of ['A sailboat, no people.', 'Without any people in frame', 'Product only', 'No visible humans', 'An empty street without a person', 'No persona']) {
  const result=storySubject(prompt,person);
  assert.equal(result.persona.id,'none',prompt);
  assert.ok(!result.persona.name && !result.persona.avatar && !result.persona.referenceImage && !result.persona.faceDescriptor);
  assert.equal(result.identityLock,false);
 }
});
test('a portrait after an empty scene still uses the chosen person',()=>{
 storySubject('No people',person);
 for(const prompt of ['Alex on the pier','Portrait with no other people','A person without a hat']) assert.deepEqual(storySubject(prompt,person),{persona:person,identityLock:true});
});
