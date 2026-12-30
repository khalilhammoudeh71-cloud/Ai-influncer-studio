import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareReel } from './callReel';

function wav(seconds: number) {
  const bytes = Buffer.alloc(44 + seconds * 32000);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(16000, 24);
  bytes.writeUInt32LE(32000, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(bytes.length - 44, 40);
  return 'data:audio/wav;base64,' + bytes.toString('base64');
}
test('recordings are validated before billing and the transcription uses speaker timing', async () => {
  let calls = 0;
  const transport: typeof fetch = async (url, init) => {
    calls++;
    assert.equal(url, 'https://api.elevenlabs.io/v1/speech-to-text');
    const form = init?.body as FormData;
    assert.equal(form.get('diarize'), 'true');
    assert.equal(form.get('model_id'), 'scribe_v2');
    assert.equal((form.get('file') as Blob).size, 32000 * 61 + 44);
    return Response.json({
      words: [{ type: 'word', speaker_id: 'original', text: 'Hello', start: 0, end: 1 }],
    });
  };
  const reel = await prepareReel('owner', wav(61), 'key', '', transport);
  assert.equal(reel.minutes, 2);
  assert.equal(calls, 0);
  const result = await reel.transcribe();
  assert.equal(calls, 1);
  assert.equal(result.lines[0].speaker, 0);
  assert.equal(result.lines[0].text, 'Hello');
});
test('refuses another workspace, malformed data, short or overlong recordings before contacting Scribe', async () => {
  let calls = 0;
  const transport = async () => {
    calls++;
    return new Response();
  };
  for (const input of [
    'https://store.test/storage/v1/object/sign/workspace-media/another/audio/recording.wav',
    'data:audio/wav;base64,AAAA',
    wav(4),
    wav(601),
  ]) {
    await assert.rejects(prepareReel('owner', input, 'key', 'https://store.test', transport));
  }
  assert.equal(calls, 0);
});
test('does not retry rejected or empty paid transcriptions', async () => {
  for (const response of [new Response('', { status: 403 }), Response.json({ words: [] })]) {
    let calls = 0;
    const task = await prepareReel('owner', wav(5), 'key', '', async () => {
      calls++;
      return response;
    });
    await assert.rejects(task.transcribe());
    assert.equal(calls, 1);
  }
});
