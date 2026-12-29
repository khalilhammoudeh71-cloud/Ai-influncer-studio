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
