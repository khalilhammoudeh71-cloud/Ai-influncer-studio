import { api } from '../../services/apiService';
import { getActiveStorageUserId } from '../../utils/accountStorage';
import { connectReply } from '../../utils/avatarPlayback';
import { startVideo } from './liveVideo';
import { readPortrait } from './portrait';
import { ReplyMeter } from './replyAudio';

// Use the call's actual playback route with a fixed greeting. No input device or conversation is opened.
export async function previewPhoto(
  url: string,
  owner: string,
  video: HTMLVideoElement,
  signal: AbortSignal,
  onLive: () => void,
) {
  const check = () => {
    signal.throwIfAborted();
    if (getActiveStorageUserId() !== owner) throw Error('Account changed');
  };
  check();
  const { image } = await readPortrait(url, signal);
  check();
  const { audioUrl } = await api.voice.previewVoice(
    'EXAVITQu4vr4xnSDxMaL', 'Hi there! This is a quick preview of your talking avatar.', undefined, undefined, 'eleven_flash_v2_5', 'en',
  );
  check();
  const bytes = await (await fetch(audioUrl, { signal })).arrayBuffer();
  check();
  const ctx = new AudioContext();
  let meter: ReplyMeter | undefined;
  let session: ReturnType<typeof startVideo> | undefined;
  let monitor: number | undefined;
  let timeout: number | undefined;
  let finish: number | undefined;
  let abort: (() => void) | undefined;
  try {
    await ctx.resume();
    const speech = await ctx.decodeAudioData(bytes);
    check();
    const sources = new Set<AudioBufferSourceNode>();
    const reply = { sources };
    const route = meter = new ReplyMeter();
    await new Promise<void>((resolve, reject) => {
      let heard = false, moving = false, sent = false;
      abort = () => reject(Error('Preview cancelled'));
      signal.addEventListener('abort', abort, { once: true });
      timeout = window.setTimeout(() => reject(Error('Preview timed out')), 46000);
      session = startVideo({
        photo: image, video, meter: route, output: () => reply,
        ready() {
          try {
            check();
            const stream = video.srcObject as MediaStream;
            const analyser = ctx.createAnalyser();
            ctx.createMediaStreamSource(stream).connect(analyser);
            const data = new Float32Array(analyser.fftSize);
            const start = video.currentTime;
            monitor = window.setInterval(() => {
              analyser.getFloatTimeDomainData(data);
              heard ||= data.some(value => Math.abs(value) > 0.004);
              moving ||= video.videoWidth > 0 && video.currentTime > start + 0.25;
              session?.sync(reply);
            }, 65);
            onLive();
            const node = ctx.createBufferSource();
            node.buffer = speech;
            sources.add(node);
            connectReply(sources, node, ctx.destination);
            node.onended = () => sources.delete(node);
            node.start();
          } catch (error) { reject(error); }
        },
        playing(active) {
          if (active) sent = true;
          window.clearTimeout(finish);
          if (sent && !active) {
            finish = window.setTimeout(() => {
              if (!sources.size && heard && moving) resolve();
              else if (!sources.size) reject(Error('Missing sound or video'));
            }, 800);
          }
        },
        error: () => reject(Error('Preview unavailable')),
      });
    });
  } finally {
    if (abort) signal.removeEventListener('abort', abort);
    window.clearInterval(monitor);
    window.clearTimeout(timeout);
    window.clearTimeout(finish);
    session?.close();
    meter?.close();
    void ctx.close();
  }
}
