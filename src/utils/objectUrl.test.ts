import test from 'node:test';
import assert from 'node:assert/strict';
import { leaseObjectUrl, withObjectUrl, releaseUnusedAttachments } from './objectUrl';

test('repeated completion events only revoke one URL once', t => {
  const revoke = t.mock.method(URL, 'revokeObjectURL');
  const file = leaseObjectUrl(new Blob(['preview']));
  file.release();
  file.release();
  assert.equal(revoke.mock.callCount(), 1);
  assert.equal(revoke.mock.calls[0].arguments[0], file.url);
});

test('failed media reads release their temporary URL', async t => {
  const revoke = t.mock.method(URL, 'revokeObjectURL');
  await assert.rejects(withObjectUrl(new Blob(), async url => {
    assert.match(url, /^blob:/);
    throw new Error('failed');
  }), /failed/);
  assert.equal(revoke.mock.callCount(), 1);
});

test('sending, trimming and clearing history retain only referenced attachments', () => {
  const released: string[] = [];
  const leases = new Map(['one', 'two'].map(key => [key, () => { released.push(key); }]));
  const draft = [{dataUrl: 'one'}];
  const message = {attachments: [{dataUrl: 'two'}]};
  releaseUnusedAttachments(leases, draft, [message]);
  releaseUnusedAttachments(leases, [], [message, {attachments: draft}]);
  assert.deepEqual(released, []);
  releaseUnusedAttachments(leases, [], [message]);
  assert.deepEqual(released, ['one']);
  releaseUnusedAttachments(leases, [], []);
  assert.deepEqual(released, ['one', 'two']);
  assert.equal(leases.size, 0);
});
