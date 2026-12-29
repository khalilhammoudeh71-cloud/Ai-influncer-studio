import { spokenImageCommand } from '../../shared/spokenImageCommand';
import { spokenImageClarification } from '../utils/spokenImageStatus';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createSpokenImageDraft } from './SpokenImageCallHelp';

test('reviewing a voice draft never submits it; Generate can submit it once', () => {
  const submitted: string[] = [];
  const draft = createSpokenImageDraft('a sunset by the sea', 'Seedream 5.5', () => true, id => submitted.push(id));
  assert.equal(draft.prompt, 'a sunset by the sea');
  assert.equal(draft.model, 'Seedream 5.5');
  assert.deepEqual(submitted, []);
  draft.confirm();
  draft.confirm();
  assert.equal(submitted.length, 1);
  assert.match(submitted[0], /^[\da-f-]{36}$/);
});

test('a draft whose call or account changed cannot submit', () => {
  const draft = createSpokenImageDraft('a sunset by the sea', null, () => false, () => {
    assert.fail('A stale draft must not send an image request');
  });
  draft.confirm();
});

test('unsupported requests get a specific explanation instead of a retry loop', () => {
  const command = spokenImageCommand('Can you send me a nude photo?');
  assert.equal(command.kind, 'clarify');
  assert.match(spokenImageClarification(command), /can’t create/);
});

test('spoken lead-ins preserve the reason a request cannot proceed', () => {
  const command = spokenImageCommand('Yeah. Okay. Send me an image of you, uh, using your profile image as a reference. Uh, just make it topless.');
  assert.equal(command.kind, 'clarify');
  assert.match(spokenImageClarification(command), /can’t create a nude photo/);
  assert.deepEqual(spokenImageCommand('Um, okay, could you send me two photos of a lake?'), { kind: 'clarify', reason: 'count' });
});

test('only harmless lead-ins can precede an image draft', () => {
  const request = 'Send me an image of a lake using Seedream 5.5.';
  assert.deepEqual(spokenImageCommand('Yeah. Okay. Uh, ' + request), { kind: 'image', prompt: 'a lake', requestedModel: 'Seedream 5.5' });
  for (const prefix of ['Yeah. Okay.', 'Okay, please do not ' + request, 'Yeah. She said ' + request, 'No. ' + request]) {
    assert.equal(spokenImageCommand(prefix).kind, 'none');
  }
});

test('short spoken requests with showing receive the correct clarification', () => {
  const command = spokenImageCommand('Yeah. Send me an image of you showing your boobs.');
  assert.equal(command.kind, 'clarify');
  assert.match(spokenImageClarification(command), /can’t create a nude photo/);
  assert.equal(spokenImageCommand('Yeah. Send me an image of you showing your new jacket.').kind, 'image');
});
