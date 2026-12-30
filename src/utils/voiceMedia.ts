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
  let video = false, duration = 0, audioOffset = 0;
  try {
    const audio = await input.getPrimaryAudioTrack();
    if (!audio) throw new InputError('This file has no audio track. Choose a recording with a voice.');
    const image = await input.getPrimaryVideoTrack();
    video = !!image;
    const tracks = image ? [image, audio] : [audio];
    const origin = await input.getFirstTimestamp(tracks);
    duration = await input.computeDuration(tracks) - origin;
    audioOffset = (await audio.getFirstTimestamp()) - origin;
    checkDuration(duration);
    if (image) checkDuration(await audio.computeDuration() - origin - audioOffset);
    const rate = await audio.getSampleRate();
    if (!Number.isFinite(rate) || rate < 8000) throw new Error('Unsupported sample rate');
    // High-resolution WAVs can be hundreds of MB even for short takes.
    // Downmix and resample a few seconds at a time at their original timestamps.
    if (rate > 48000) {
      const output = new AudioBuffer({length:Math.round(duration*48000), numberOfChannels:1, sampleRate:48000});
      const block = new Float32Array(5*rate);
      let cursor = 0, found = false;
      async function flush() {
        const count = Math.min(block.length,Math.round(duration*rate)-cursor);
        if (count <= 0) return;
        const source = new AudioBuffer({length:count,numberOfChannels:1,sampleRate:rate});
        source.getChannelData(0).set(block.subarray(0,count));
        const normalized = await mono(source,48000);
        const offset = Math.round(cursor*48000/rate);
        if (offset < output.length) output.copyToChannel(normalized.getChannelData(0),0,offset);
        block.fill(0);
        cursor += count;
      }
      for await (const frame of new AudioBufferSink(audio).buffers()) {
        const start = Math.round((frame.timestamp-origin)*rate);
        const part = frame.buffer;
        if (part.sampleRate !== rate) throw new Error('Unexpected audio sample rate');
        const channels = Array.from({length:part.numberOfChannels},(_,i) => part.getChannelData(i));
        for (let j = Math.max(0,cursor-start); j < part.length && start+j < Math.round(duration*rate); j++) {
          while (start+j >= cursor+block.length) await flush();
          for (const data of channels) block[start+j-cursor] += data[j]/channels.length;
          found = true;
        }
      }
      if (!found) throw new Error('No decoded samples');
      await flush();
      return {file,original:output,video};
    }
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
    // If Web Audio must do the decoding, pass only the compressed audio
    // packets when the container is readable. Never load all video bytes.
    const encoded = video ? await audioOnly(input) : file;
    const decoded = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await encoded.arrayBuffer())
      .catch(() => { throw new Error('No readable audio track. Try WAV, MP3 or an MP4 with AAC audio.'); });
    checkDuration(decoded.duration);
    const original = await mono(decoded,decoded.sampleRate);
    if (!video || !duration) return {file,original,video};
    // The demuxed track starts at zero. Put any leading video-only time back
    // before replacing its soundtrack, and trim codec padding at the end.
    const aligned = new AudioBuffer({length:Math.round(duration*original.sampleRate),
      sampleRate:original.sampleRate,numberOfChannels:1});
    const start = Math.round(audioOffset*original.sampleRate);
    if (start >= aligned.length) throw new Error('The soundtrack begins after the video ends.');
    aligned.copyToChannel(original.getChannelData(0),0,Math.max(0,start));
    return {file,original:aligned,video};
  } finally {
    input.dispose();
  }
}

async function audioOnly(input:import('mediabunny').Input) {
  const mb = await import('mediabunny');
  const track = await input.getPrimaryAudioTrack();
  const codec = await track?.getCodec(), decoderConfig = await track?.getDecoderConfig();
  if (!track || !codec || !decoderConfig) throw new Error('Could not read this soundtrack. Try MP4 with AAC audio.');
  const target = new mb.BufferTarget();
  const output = new mb.Output({format:new mb.Mp4OutputFormat(), target});
  const audio = new mb.EncodedAudioPacketSource(codec);
  try {
    output.addAudioTrack(audio);
    await output.start();
    const first = await track.getFirstTimestamp();
    for await (const packet of new mb.EncodedPacketSink(track).packets()) {
      await audio.add(packet.clone({timestamp:packet.timestamp-first}),{decoderConfig});
    }
    audio.close();
    await output.finalize();
    return new Blob([target.buffer!],{type:'audio/mp4'});
  } catch {
    await output.cancel().catch(()=>{});
    throw new Error('Could not read this soundtrack. Try MP4 with AAC audio.');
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
