import { MAX_VOICE_SECONDS } from '../../shared/voiceIsolation';
import { audioBufferToWavBlob, isCloneMediaFile } from './audioUtils';

export type VoiceMedia = {
  file: File;
  original: AudioBuffer;
  video: boolean;
};

class InputError extends Error {}
function checkDuration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 5) throw new InputError('Choose at least 5 seconds of audio.');
  if (seconds > MAX_VOICE_SECONDS + 0.05) throw new InputError('Choose a clip up to 10 minutes long. The whole clip will be processed.');
}

export async function mono(buffer: AudioBuffer, rate: number) {
  if (buffer.numberOfChannels === 1 && rate === buffer.sampleRate) return buffer;
  const context = new OfflineAudioContext(1, Math.round(buffer.duration * rate), rate);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start();
  return context.startRendering();
}

// Read the audio track alone, including any initial offset relative to the video.
// AudioBufferSink decodes incrementally, avoiding a copy of the whole video.
export async function readVoiceMedia(file: File): Promise<VoiceMedia> {
  if (!file.size || (!isCloneMediaFile(file) && !/\.(opus|aiff?)$/i.test(file.name))) {
    throw new InputError('Choose an audio or video file containing a voice.');
  }
  const { Input, ALL_FORMATS, BlobSource, AudioBufferSink } = await import('mediabunny');
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(file) });
  let video = false;
  try {
    const audio = await input.getPrimaryAudioTrack();
    if (!audio) throw new InputError('This file has no audio track. Choose a recording with a voice.');
    const image = await input.getPrimaryVideoTrack();
    video = !!image;
    const tracks = image ? [image, audio] : [audio];
    const origin = await input.getFirstTimestamp(tracks);
    const duration = await input.computeDuration(tracks) - origin;
    checkDuration(duration);
    if (image) checkDuration(await audio.computeDuration() - await audio.getFirstTimestamp());
    const rate = await audio.getSampleRate();
    if (!Number.isFinite(rate) || rate < 8000 || rate > 96000) throw new Error('Unsupported sample rate');
    const buffer = new AudioBuffer({length:Math.round(duration * rate), numberOfChannels:1, sampleRate:rate});
    const samples = buffer.getChannelData(0);
    let decoded = false;
    for await (const frame of new AudioBufferSink(audio).buffers()) {
      const start = Math.round((frame.timestamp - origin) * rate);
      const part = frame.buffer;
      if (part.sampleRate !== rate) throw new Error('Unexpected audio sample rate');
      for (let channel = 0; channel < part.numberOfChannels; channel++) {
        const data = part.getChannelData(channel);
        for (let i = Math.max(0, -start); i < data.length && start + i < samples.length; i++) {
          samples[start+i] += data[i] / part.numberOfChannels;
        }
      }
      decoded = true;
    }
    if (!decoded) throw new Error('No decoded samples');
    return {file, original: await mono(buffer, Math.min(rate, 48000)), video};
  } catch (error) {
    if (error instanceof InputError) throw error;
    // Some browsers support more audio codecs via Web Audio than WebCodecs.
    if (file.size > 256 * 1024 * 1024) throw new Error('This browser could not read the track. Try MP4 with AAC audio or a WAV file.');
    const decoded = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await file.arrayBuffer())
      .catch(() => { throw new Error('No readable audio track. Try WAV, MP3 or an MP4 with AAC audio.'); });
    checkDuration(decoded.duration);
    return {file, original: await mono(decoded, decoded.sampleRate), video};
  } finally {
    input.dispose();
  }
}

export async function prepareVoiceUpload(buffer: AudioBuffer) {
  // The workspace accepts 20 MiB of audio. Resample when needed, never crop.
  const rate = [48000, 44100, 32000, 24000, 22050, 16000].find(r =>
    r <= buffer.sampleRate && 2 * r * buffer.duration + 44 <= 20 * 1024 * 1024
  ) ?? Math.min(16000, buffer.sampleRate);
  const wav = audioBufferToWavBlob(await mono(buffer, rate));
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Unable to prepare the audio track.'));
    reader.readAsDataURL(wav);
  });
}

export async function decodeIsolation(url: string, original?: AudioBuffer) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Could not download the isolated track. Check the operation again.');
  const rate = original?.sampleRate ?? 44100;
  const decoded = await new OfflineAudioContext(1, 1, rate).decodeAudioData(await response.arrayBuffer());
  const track = await mono(decoded, rate);
  if (original && Math.abs(track.duration - original.duration) > 0.5) {
    throw new Error('The returned audio length differs from your recording. Check the operation before trying again.');
  }
  if (!original || original.length === track.length) return track;
  // Remove any final codec padding so toggling tracks keeps the playhead in sync.
  const aligned = new AudioBuffer({length:original.length, numberOfChannels:1, sampleRate:rate});
  aligned.copyToChannel(track.getChannelData(0).subarray(0, aligned.length), 0);
  return aligned;
}
