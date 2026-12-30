import test from 'node:test';
import assert from 'node:assert/strict';
import { callPortrait } from '../shared/callPortrait';
import { verifySpokenImageJob, SPOKEN_IMAGE_FALLBACK } from './spokenImageJob';
import { createSpokenImageDraft } from '../src/components/SpokenImageCallHelp';

test('a hosted selfie reaches the verified job only after confirmation', async () => {
  const finalizedTurn = 'Yeah. Can you send me a selfie at the beach using Seedream 5.5?';
  const command = callPortrait(finalizedTurn);
  assert.ok(command);
  assert.match(command.prompt, /beach/);
  assert.match(command.prompt, /current profile picture/);
  let charges = 0;
  const deps = {
    catalog: async () => [{id:SPOKEN_IMAGE_FALLBACK, name:'Seedream 5.5',hasReferenceImage:true}],
    authorizeSpend: async () => { charges++; },
  };
  const input = {...command, finalizedTurn, portraitShortcut:true};
  const submissions: Promise<unknown>[] = [];
  const draft = createSpokenImageDraft(command.prompt,command.requestedModel,()=>true,()=>{
    submissions.push(verifySpokenImageJob(input,deps));
  });
  assert.equal(submissions.length,0);
  const reviewed = [{ id: SPOKEN_IMAGE_FALLBACK, name: 'Seedream 5.5', credits: 2 }];
  draft.confirm(reviewed);
  draft.confirm(reviewed);
  await Promise.all(submissions);
  assert.equal(charges,1);
  await assert.rejects(verifySpokenImageJob({...input,prompt:'Another scene'},deps));
  await assert.rejects(verifySpokenImageJob({...input,requestedModel:null},deps));
  assert.equal(charges,1);
});

test('common spoken portrait requests work without silently dropping extra instructions', () => {
  for (const phrase of ['Send me a selfie.', 'Can you take a photo of yourself?', 'Show me your profile picture', 'Before that, I want you to send me an image of you in the park.', 'Snap a selfie using Seedream 5.5']) {
    assert.ok(callPortrait(phrase), phrase);
  }
  for (const phrase of ['Never send me a selfie', 'I said send me a selfie', 'Send me a selfie and post it', 'Send me two selfies', 'Send me a selfie using Unknown Model', 'Send me a selfie in a different scene']) {
    assert.equal(callPortrait(phrase),null,phrase);
  }
});

test('selfie of you and of yourself retain the scene and requested model', () => {
  const plain = callPortrait('Send me a selfie');
  assert.ok(plain);
  assert.deepEqual(callPortrait('Can you send me a selfie of you?'), plain);
  const beach = callPortrait('Could you send me a selfie of yourself at the beach using Seedream 5.5?');
  assert.match(beach?.prompt ?? '', /beach/);
  assert.equal(beach?.requestedModel, 'Seedream 5.5');
  assert.equal(callPortrait('Can you send me a selfie of you and post it?'), null);
});
