import { strict as assert } from 'node:assert';
import test from 'node:test';
import { prepareStudioVideoSource } from './studioVideoSource';

test('keeps saved links and small inline video sources unchanged', async () => {
  const unchanged = async () => { throw new Error('Should not upload'); };
  assert.equal(await prepareStudioVideoSource('https://example.invalid/test.mp4', unchanged), 'https://example.invalid/test.mp4');
  assert.equal(await prepareStudioVideoSource('data:video/mp4;base64,AAAA', unchanged), 'data:video/mp4;base64,AAAA');
});

test('uploads large inline video and sends only a usable source URL', async () => {
  const video = 'data:video/mp4;base64,' + 'A'.repeat(3_500_001);
  const url = 'https://example.invalid/private/source.mp4?token=fixture';
  assert.equal(await prepareStudioVideoSource(video, async (values) => {
    assert.deepEqual(values, [video]);
    return [url];
  }), url);
});

test('does not submit an oversized source after storage fails', async () => {
  const video = 'data:video/mp4;base64,' + 'A'.repeat(3_500_001);
  await assert.rejects(prepareStudioVideoSource(video, async () => { throw new Error('Private upload failed'); }), /Private upload failed/);
  await assert.rejects(prepareStudioVideoSource(video, async () => ['supabase-media://fixture/video/source.mp4']), /prepare the video/);
});
