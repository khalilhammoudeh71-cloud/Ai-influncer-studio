import { spokenImageCommand } from '../../shared/spokenImageCommand';
import { spokenImageClarification } from '../utils/spokenImageStatus';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createSpokenImageDraft } from './SpokenImageCallHelp';

const reviewed = [{ id: 'test:seedream', name: 'Seedream 5.5', credits: 7 }];

test('reviewing a voice draft never submits it; Generate can submit it once', () => {
  const submitted: string[] = [];
  const draft = createSpokenImageDraft('a sunset by the sea', 'Seedream 5.5', () => true, (id, prices) => {
    assert.deepEqual(prices, reviewed);
    submitted.push(id);
  });
  assert.equal(draft.prompt, 'a sunset by the sea');
  assert.equal(draft.model, 'Seedream 5.5');
  assert.deepEqual(submitted, []);
  draft.confirm([]);
  assert.equal(submitted.length, 0);
  draft.confirm(reviewed);
  draft.confirm(reviewed);
  assert.equal(submitted.length, 1);
  assert.match(submitted[0], /^[\da-f-]{36}$/);
});

test('a draft whose call or account changed cannot submit', () => {
  const draft = createSpokenImageDraft('a sunset by the sea', null, () => false, () => {
    assert.fail('A stale draft must not send an image request');
  });
  draft.confirm(reviewed);
});

test('incomplete requests get a clarification', () => {
  const command = spokenImageCommand('Can you send me an image?');
  assert.equal(command.kind, 'clarify');
  assert.match(spokenImageClarification(command), /What should be in the picture/);
});

test('spoken lead-ins preserve the batch clarification', () => {
  assert.deepEqual(spokenImageCommand('Um, okay, could you send me two photos of a lake?'), { kind: 'clarify', reason: 'count' });
});

test('only harmless lead-ins can precede an image draft', () => {
  const request = 'Send me an image of a lake using Seedream 5.5.';
  assert.deepEqual(spokenImageCommand('Yeah. Okay. Uh, ' + request), { kind: 'image', prompt: 'a lake', requestedModel: 'Seedream 5.5' });
  for (const prefix of ['Yeah. Okay.', 'Okay, please do not ' + request, 'Yeah. She said ' + request, 'No. ' + request]) {
    assert.equal(spokenImageCommand(prefix).kind, 'none');
  }
});

test('short spoken requests preserve scene details', () => {
  assert.equal(spokenImageCommand('Yeah. Send me an image of you showing your new jacket.').kind, 'image');
});
