import * as mb from 'mediabunny';
import { MediaBlob } from './mediaBlob';

export type ExportFormat = 'wav' | 'mp3' | 'm4a' | 'mp4';

export async function audioEncoder(codec: 'mp3' | 'aac', numberOfChannels:number) {
  const settings = {numberOfChannels, sampleRate:48000, bitrate:160000};
  if (!await mb.canEncodeAudio(codec, settings)) {
    if (codec === 'aac') (await import('@mediabunny/aac-encoder')).registerAacEncoder();
    else (await import('@mediabunny/mp3-encoder')).registerMp3Encoder();
  }
  return new mb.AudioBufferSource({codec, bitrate:settings.bitrate});
}

async function pictureSource(output: mb.Output, input: mb.Input, onProgress: (n:number) => void) {
  const video = await input.getPrimaryVideoTrack(), audio = await input.getPrimaryAudioTrack();
  if (!video || !audio) throw new Error('The source video is missing a track.');
  const codec = await video.getCodec(), config = await video.getDecoderConfig();
  const origin = await input.getFirstTimestamp([video, audio]);
  const duration = await input.computeDuration([video, audio]) - origin;

  // Preserve the original frames, dimensions and rotation whenever possible.
  if (codec && config && ['avc','hevc'].includes(codec)) {
    const pictures = new mb.EncodedVideoPacketSource(codec);
    output.addVideoTrack(pictures, {rotation:await video.getRotation()});
    return async () => {
      for await (const packet of new mb.EncodedPacketSink(video).packets()) {
        const timestamp = packet.timestamp - origin;
        await pictures.add(packet.clone({timestamp}), {decoderConfig:config});
        onProgress(timestamp / duration);
      }
      pictures.close();
    };
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(await video.getDisplayWidth() / 2) * 2;
  canvas.height = Math.ceil(await video.getDisplayHeight() / 2) * 2;
  const context = canvas.getContext('2d')!;
  const pictures = new mb.CanvasSource(canvas, {codec:'avc', bitrate:mb.QUALITY_HIGH});
  output.addVideoTrack(pictures);
  return async () => {
    for await (const frame of new mb.CanvasSink(video, {poolSize:2}).canvases()) {
      context.drawImage(frame.canvas, 0, 0, canvas.width, canvas.height);
      await pictures.add(frame.timestamp - origin, frame.duration);
      onProgress((frame.timestamp - origin) / duration);
    }
    pictures.close();
  };
}

function waveform(output: mb.Output, buffer: AudioBuffer, onProgress: (n:number) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const context = canvas.getContext('2d')!;
  const frames = new mb.CanvasSource(canvas, {codec:'avc', bitrate:1_500_000});
  output.addVideoTrack(frames);
  const samples = buffer.getChannelData(0);
  const stride = samples.length / 142;
  const heights = Array.from({length:142}, (_, i) => {
    let peak = 0;
    for (let j = Math.floor(i * stride); j < Math.floor((i+1) * stride); j++) peak = Math.max(peak, Math.abs(samples[j]));
    return Math.max(4, Math.sqrt(peak) * 372);
  });
  const background = context.createRadialGradient(640, 360, 0, 640, 360, 748);
  background.addColorStop(0, '#242735');
  background.addColorStop(1, '#0b0c11');
  const stamp = (s:number) => Math.floor(s/60) + ':' + String(Math.floor(s%60)).padStart(2,'0');
  return async () => {
    const fps = 12;
    for (let frame = 0; frame < Math.ceil(buffer.duration * fps); frame++) {
      const time = frame / fps;
      const progress = time / buffer.duration;
      context.fillStyle = background;
      context.fillRect(0, 0, 1280, 720);
      heights.forEach((height, i) => {
        context.fillStyle = i < progress * heights.length ? '#edcc84' : '#626b81';
        context.fillRect(74 + 8*i, 360 - height/2, 5, height);
      });
      context.fillStyle = '#f8e7bb';
      context.fillRect(74 + progress*1134, 156, 2, 408);
      context.font = '26px monospace';
      context.textAlign = 'center';
      context.fillText(stamp(time) + '  /  ' + stamp(buffer.duration), 640, 625);
      await frames.add(time, Math.min(1/fps, buffer.duration-time));
      onProgress(progress);
    }
    frames.close();
  };
}

export async function exportVoice(format: Exclude<ExportFormat,'wav'>, enhanced: AudioBuffer, video?: File,
  onProgress: (n:number) => void = () => {}) {
  const mp3 = format === 'mp3';
  const input = format === 'mp4' && video ? new mb.Input({formats:mb.ALL_FORMATS, source:new mb.BlobSource(video)}) : null;
  const file = new MediaBlob();
  const target = new mb.StreamTarget(new WritableStream<mb.StreamTargetChunk>({
    write:chunk => file.write(chunk),
  }), {chunked:true, chunkSize:4*1024*1024});
  const output = new mb.Output({
    format:mp3 ? new mb.Mp3OutputFormat() : new mb.Mp4OutputFormat({fastStart:false}), target,
  });
  try {
    const numberOfChannels = enhanced.numberOfChannels;
    const audio = await audioEncoder(mp3 ? 'mp3' : 'aac', numberOfChannels);
    let track = enhanced;
    if (enhanced.sampleRate !== 48000) {
      const context = new OfflineAudioContext(numberOfChannels, Math.round(enhanced.duration * 48000), 48000);
      const source = context.createBufferSource();
      source.buffer = enhanced;
      source.connect(context.destination);
      source.start();
      track = await context.startRendering();
    }
    const pictures = input ? await pictureSource(output, input, onProgress)
      : format === 'mp4' ? waveform(output, track, onProgress) : undefined;
    output.addAudioTrack(audio);
    await output.start();
    await Promise.all([
      pictures?.(),
      (async () => {
        // Feed bounded chunks so a long clip never needs one huge encoder input.
        for (let i = 0; i < track.length; i += 48000) {
          const chunk = new AudioBuffer({numberOfChannels, length:Math.min(48000, track.length-i), sampleRate:48000});
          for (let channel=0; channel<numberOfChannels; channel++) {
            chunk.copyToChannel(track.getChannelData(channel).subarray(i, i+chunk.length), channel);
          }
          await audio.add(chunk);
          if (!pictures) onProgress((i+chunk.length) / track.length);
        }
        audio.close();
      })(),
    ]);
    await output.finalize();
    return file.finish(mp3 ? 'audio/mpeg' : format === 'm4a' ? 'audio/mp4' : 'video/mp4');
  } catch (error) {
    await output.cancel().catch(() => {});
    throw error;
  } finally {
    input?.dispose();
  }
}
