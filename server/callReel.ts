import { recordedLines } from '../shared/callReel';
import { VoiceLifecycleError } from './personaVoiceLifecycle';
import { loadVoiceUploadReferences } from './voiceUploadReferences';

export async function prepareReel(
  owner: string,
  input: unknown,
  key: string,
  storage: string,
  transport = fetch
) {
  if (!key) throw new VoiceLifecycleError('Connect ElevenLabs to transcribe a recording.', 503);
  const [audio] = await loadVoiceUploadReferences([input], owner, storage, transport);
  const bytes = Buffer.from(audio.split(',')[1] || '', 'base64');
  // The editor always sends mono 16 kHz PCM. Only the reviewed recording is transcribed.
  if (
    bytes.length < 44 ||
    bytes.toString('ascii', 0, 4) !== 'RIFF' ||
    bytes.toString('ascii', 8, 16) !== 'WAVEfmt ' ||
    bytes.readUInt32LE(16) !== 16 ||
    bytes.readUInt32LE(4) !== bytes.length - 8 ||
    bytes.readUInt32LE(28) !== 32000 ||
    bytes.readUInt16LE(32) !== 2 ||
    bytes.length % 2 !== 0 ||
    bytes.readUInt16LE(20) !== 1 ||
    bytes.readUInt16LE(22) !== 1 ||
    bytes.readUInt32LE(24) !== 16000 ||
    bytes.readUInt16LE(34) !== 16 ||
    bytes.toString('ascii', 36, 40) !== 'data' ||
    bytes.readUInt32LE(40) !== bytes.length - 44 ||
    bytes.length < 44 + 32000 * 5 ||
    bytes.length > 44 + 32000 * 600
  )
    throw new VoiceLifecycleError('Choose a recording between 5 seconds and 10 minutes.', 400);
  return {
    minutes: Math.ceil((bytes.length - 44) / (32000 * 60)),
    async transcribe() {
      const form = new FormData();
      form.set('model_id', 'scribe_v2');
      form.set('diarize', 'true');
      form.set('tag_audio_events', 'false');
      form.set('timestamps_granularity', 'word');
      form.set('file', new Blob([new Uint8Array(bytes)], { type: 'audio/wav' }), 'conversation.wav');
      const response = await transport('https://api.elevenlabs.io/v1/speech-to-text', {
        method: 'POST',
        headers: { 'xi-api-key': key },
        body: form,
        redirect: 'error',
        signal: AbortSignal.timeout(100000),
      });
      if (!response.ok)
        throw new VoiceLifecycleError(
          'ElevenLabs could not transcribe this recording. Check speech-to-text access and credits.',
          502
        );
      const lines = recordedLines((await response.json()).words, (bytes.length - 44) / 32000);
      if (!lines.length)
        throw new VoiceLifecycleError('No timed speech found. Choose a clearer recording.', 422);
      return { lines };
    },
  };
}
