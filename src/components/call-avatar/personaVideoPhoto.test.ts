import { test } from 'node:test';
import assert from 'node:assert/strict';
import { availableCallPhotos, chosenCallPhoto, callPreference, saveRelaxedPose } from './personaVideoPhoto';

const base = 'https://example.test/storage/v1/object/sign/workspace-media/owner/image/base.png?token=one';
const alternate = 'https://example.test/storage/v1/object/sign/workspace-media/owner/image/arms.png?token=two';
const face = {id:'r',name:'R',referenceImage:base,identityReferences:[base, alternate,'hidden'].map((image,i)=>({image,approved:i!==2,view:'front' as const}))};

test('a wider call photo is an explicit alternative to keeping the exact frame',async()=>{
  const { poseEdits } = await import('./personaVideoPhoto');
  assert.match(poseEdits.relaxed,/exact frame/);
  assert.match(poseEdits.gestures,/waist|waistline/);
  assert.match(poseEdits.gestures,/both hands.*visible/i);
  assert.match(poseEdits.gestures,/face.*outfit/i);
  assert.match(poseEdits.gestures,/keep.*already visible/i);
  assert.doesNotMatch(poseEdits.gestures,/exact frame/);
});

test('a video-only photo uses live approved references, survives rotating URLs and resets on a new primary',()=>{
  const choice=callPreference(face,alternate);
  assert.doesNotMatch(choice,/token=/);
  const updated={...face,identityReferences:face.identityReferences.map(r=>({...r,image:r.image.replace('two','fresh')}))};
  assert.equal(chosenCallPhoto(updated,choice,'owner'),alternate.replace('two','fresh'));
  assert.equal(chosenCallPhoto(face,null,'owner'),base);
  assert.deepEqual(availableCallPhotos(face),[base,alternate]);
  assert.throws(()=>callPreference(face,'hidden'));
  assert.equal(chosenCallPhoto({...face,identityReferences:[face.identityReferences[0]]},choice,'owner'),base);
  assert.equal(chosenCallPhoto({...face,referenceImage:alternate},choice,'owner'),alternate);
  assert.equal(chosenCallPhoto({...face,identityReferences:[]},choice,'owner'),undefined);
});

test('a pose preview stays separate from the profile and cannot become active without an identity match',async()=>{
  const pose='supabase-media://owner/image/new.jpg';
  const check=async()=>({status:'passed'});
  await assert.rejects(saveRelaxedPose(face,pose,'owner',async()=>({status:'uncertain'})));
  await assert.rejects(saveRelaxedPose(face,'https://other.test/new.jpg','owner',check));
  const choice=await saveRelaxedPose(face,pose,'owner',check);
  assert.equal(chosenCallPhoto(face,choice,'owner'),pose);
  assert.equal(chosenCallPhoto(face,choice,'different'),base);
  assert.equal(chosenCallPhoto({...face,referenceImage:alternate},choice,'owner'),alternate);
  assert.equal(chosenCallPhoto({...face,identityReferences:[]},choice,'owner'),undefined);
  assert.equal(face.referenceImage,base);
});
