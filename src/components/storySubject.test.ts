import test from 'node:test';
import assert from 'node:assert/strict';
import { storySubject, storyReference, continuationPrompt } from './storySubject';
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

test('later shots reference the original frame instead of accumulating changes', () => {
  const frames = ['pier', 'lighthouse', 'sunset'].map(imageUrl => ({
    referenceKey: 'boat', result: { imageUrl },
  }));
  assert.equal(storyReference(frames, 0, 'boat'), undefined);
  assert.equal(storyReference(frames, 2, 'boat'), 'pier');
  assert.equal(storyReference(frames, 2, 'portrait'), undefined);
});

test('retries ignore stale failed results and never reference later frames', () => {
  const frames = [
    {referenceKey:'boat', imageFailed:true, result:{imageUrl:'stale'}},
    {referenceKey:'person', result:{imageUrl:'portrait'}},
    {referenceKey:'boat', result:{imageUrl:'harbor'}},
  ];
  assert.equal(storyReference(frames, 1, 'boat'), undefined);
  assert.equal(storyReference(frames, 2, 'boat'), undefined);
  assert.equal(storyReference(frames, 3, 'boat'), 'harbor');
});

test('continuations preserve the new action and respect exclusions', () => {
  assert.match(continuationPrompt('Returning at sunset',true), /Returning at sunset.*No people/);
  assert.doesNotMatch(continuationPrompt('Portrait',false), /No people/);
});
