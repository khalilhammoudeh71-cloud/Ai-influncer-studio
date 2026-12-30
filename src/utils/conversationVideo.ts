import { captions } from './callReel';
import * as mb from 'mediabunny';
import { audioEncoder } from './voiceExport';
import { MediaBlob } from './mediaBlob';
import {
  fps,
  formats,
  frameAt,
  panel,
  sampleRate,
  type Camera,
  type Format,
  type Timeline,
} from './conversationTimeline';

export type Shot = {
  format: Format;
  camera: Camera;
  labels: boolean;
  captions?: boolean;
  title?: string;
  visible?: number[];
  stills?: boolean;
};

export async function checkConversationVideo(format: Format) {
  const [width, height] = formats[format];
  if (!(await mb.canEncodeVideo('avc', { width, height, bitrate: mb.QUALITY_HIGH }))) {
    throw Error('This browser cannot encode H.264 at this size. Try Chrome on desktop.');
  }
}

type Picture = HTMLCanvasElement | OffscreenCanvas | HTMLImageElement;
type Rect = ReturnType<typeof panel>;

function paint(ctx: CanvasRenderingContext2D, picture: Picture, box: Rect, name: string, active: boolean) {
  const { x, y, w, h } = box;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const scale = Math.max(w / picture.width, h / picture.height);
  function draw(factor: number) {
    const width = picture.width * factor,
      height = picture.height * factor;
    ctx.drawImage(picture, x + (w - width) / 2, y + (h - height) * 0.35, width, height);
  }
  const contain = Math.min(w / picture.width, h / picture.height);
  if (scale > contain * 1.48) {
    // Keep the entire portrait visible for extreme changes in aspect ratio.
    ctx.globalAlpha = 0.2;
    draw(scale);
    ctx.globalAlpha = 1;
    draw(contain);
  } else draw(scale);
  if (active) {
    ctx.strokeStyle = '#e7c477';
    ctx.lineWidth = 8;
    ctx.strokeRect(x, y, w, h);
  }
  if (name) {
    const size = Math.round(Math.min(30, w * 0.06, h * 0.067));
    ctx.font = '600 ' + size + 'px system-ui, sans-serif';
    const width = Math.min(w - 64, ctx.measureText(name).width);
    ctx.fillStyle = 'rgba(13,13,15,.8)';
    ctx.beginPath();
    ctx.roundRect(x + 16, y + h - size - 36, width + 26, size + 20, 10);
    ctx.fill();
    ctx.fillStyle = active ? '#f3d28b' : 'white';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, x + 29, y + h - 26 - size / 2, width);
  }
  ctx.restore();
}

function* timestamps(offset: number, length: number, frames: number) {
  for (let i = 0; i < frames; i++) yield offset + Math.min(i / fps, Math.max(0, length - 0.001));
}

function overlay(ctx: CanvasRenderingContext2D, text: string, title = false) {
  const { width: w, height: h } = ctx.canvas;
  const size = Math.round(Math.min(w, h) * (title ? 0.051 : 0.058));
  ctx.save();
  ctx.font = '750 ' + size + 'px system-ui, sans-serif';
  const width = Math.min(w * 0.83, ctx.measureText(text).width);
  const y = h * (title ? 0.1 : 0.8);
  ctx.fillStyle = title ? '#efce86' : 'rgba(12,12,16,.88)';
  ctx.beginPath();
  ctx.roundRect((w - width) / 2 - size * 0.52, y - size * 0.85, width + size * 1.04, size * 1.7, size * 0.35);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = title ? '#161310' : 'white';
  ctx.fillText(text, w / 2, y, width);
  ctx.restore();
}

// Ignore audio embedded by avatar providers. The reviewed mix is the master clock.
export async function composeConversation(
  clips: (Blob | HTMLImageElement)[],
  names: string[],
  plan: Timeline,
  mix: AudioBuffer,
  shot: Shot,
  progress: (percent: number) => void,
  signal: AbortSignal
) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = formats[shot.format];
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const file = new MediaBlob();
  const target = new mb.StreamTarget(
    new WritableStream<mb.StreamTargetChunk>({
      write: (chunk) => file.write(chunk),
    }),
    { chunked: true, chunkSize: 4 * 1024 * 1024 }
  );
  const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: false }), target });
  const inputs = clips.map((blob) =>
    blob instanceof Blob ? new mb.Input({ formats: mb.ALL_FORMATS, source: new mb.BlobSource(blob) }) : null
  );
  const frameCount = Math.round(plan.duration * fps);
  const readers: (ReturnType<mb.CanvasSink['canvasesAtTimestamps']> | null)[] = [];
  const subs = shot.captions ? captions(plan) : [];
  let page = 0;
  const visible = shot.visible ?? names.map((_, i) => i);
  try {
    for (const [i, input] of inputs.entries()) {
      if (!input) {
        readers.push(null);
        continue;
      }
      const video = await input.getPrimaryVideoTrack();
      if (!video || !(await video.canDecode()))
        throw Error('Could not decode the video for ' + names[i] + '.');
      const start = await video.getFirstTimestamp(),
        length = (await video.computeDuration()) - start;
      if (!Number.isFinite(length) || length < plan.duration - 0.25) {
        throw Error('The animation for ' + names[i] + ' ended early. Check that clip in Jobs.');
      }
      readers.push(
        new mb.CanvasSink(video, { poolSize: 2 }).canvasesAtTimestamps(timestamps(start, length, frameCount))
      );
    }
    const pictures = new mb.CanvasSource(canvas, { codec: 'avc', bitrate: mb.QUALITY_HIGH });
    const audio = await audioEncoder('aac', 1);
    output.addVideoTrack(pictures, { frameRate: fps });
    output.addAudioTrack(audio);
    await output.start();
    const encodeAudio = async () => {
      for (let i = 0; i < mix.length; i += sampleRate) {
        signal.throwIfAborted();
        const chunk = new AudioBuffer({
          numberOfChannels: 1,
          length: Math.min(sampleRate, mix.length - i),
          sampleRate,
        });
        chunk.copyToChannel(mix.getChannelData(0).subarray(i, i + chunk.length), 0);
        await audio.add(chunk);
      }
      audio.close();
    };
    const encodeVideo = async () => {
      for (let i = 0; i < frameCount; i++) {
        signal.throwIfAborted();
        const time = i / fps;
        const frames = await Promise.all(readers.map((reader) => reader?.next()));
        const { focus, speaker } = frameAt(plan, time, shot.camera);
        const focused = focus !== null && visible.includes(focus);
        ctx.fillStyle = '#0e0e10';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        frames.forEach((frame, j) => {
          if (focused && focus !== visible[j]) return;
          const picture = frame?.value?.canvas ?? (clips[j] instanceof Blob ? null : clips[j]);
          if (!picture) throw Error('Missing video frame for ' + names[j] + '.');
          const box = panel(focused ? 1 : names.length, focused ? 0 : j, canvas.width, canvas.height);
          paint(
            ctx,
            picture,
            box,
            shot.labels ? names[j] : '',
            !focused && visible.length > 1 && visible[j] === speaker
          );
        });
        while (page < subs.length && time >= subs[page].end) page++;
        if (subs[page] && time >= subs[page].start) overlay(ctx, subs[page].text);
        if (shot.title && time < 2.6) overlay(ctx, shot.title, true);
        await pictures.add(i / fps, 1 / fps);
        if (i % 6 === 0) progress(Math.floor((i / frameCount) * 100));
      }
      pictures.close();
    };
    await Promise.all([encodeVideo(), encodeAudio()]);
    await output.finalize();
    return file.finish('video/mp4');
  } catch (error) {
    await output.cancel().catch(() => {});
    throw error;
  } finally {
    await Promise.allSettled(readers.map((reader) => reader?.return(undefined)));
    inputs.forEach((input) => input?.dispose());
  }
}
