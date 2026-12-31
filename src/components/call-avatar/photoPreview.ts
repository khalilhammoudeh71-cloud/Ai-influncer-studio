import { api } from '../../services/apiService';
import { getActiveStorageUserId } from '../../utils/accountStorage';
import { connectReply } from '../../utils/avatarPlayback';
import { startVideo } from './liveVideo';
import { readPortrait } from './portrait';
import { ReplyMeter } from './replyAudio';
import { onVideoAdvancing } from './videoReady';
import { previewTiming } from './previewTiming';
import { checkedPreviewAudio, PreviewVoiceError, type PreviewVoice } from './previewVoice';

async function greeting(voice: PreviewVoice, signal: AbortSignal) {
  const { voiceId, language, model, settings } = voice;
  const text = language === 'ar'
    ? 'أهلاً! كيفك اليوم؟ هذه تجربة قصيرة للصوت والصورة.'
    : 'Hi there! It’s good to see you. How’s your day going?';
  try {
    const result = model === 'grok-tts'
      ? await api.voice.generateSpeech({ engine: model, voiceId, text, activePersona: settings, isPreview: true }, { signal })
      : await api.voice.previewVoice(voiceId, text, undefined, 'neutral', model, language, settings);
    return checkedPreviewAudio(voice, result);
  } catch {
    throw new PreviewVoiceError();
  }
}

// Use the call's actual playback route with a fixed greeting. No input device or conversation is opened.
export async function previewPhoto(
  url: string,
  owner: string,
  voice: PreviewVoice,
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
  const audioUrl = await greeting(voice, signal);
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
  let cancelFrames: (() => void) | undefined;
  let probe: Awaited<ReturnType<typeof previewTiming>>;
  try {
    await ctx.resume();
    const speech = await ctx.decodeAudioData(bytes);
    check();
    if (new URLSearchParams(location.search).get('avatarTiming') === '1') {
      probe = await previewTiming(video).catch(() => undefined);
    }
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
            probe?.start();
            monitor = window.setInterval(() => {
              analyser.getFloatTimeDomainData(data);
              const index = heard ? -1 : data.findIndex(value => Math.abs(value) > 0.004);
              if (index >= 0) {
                heard = true;
                if (probe) probe.timing.sound = performance.now() - (data.length - index) * 1000 / ctx.sampleRate
                  + (session?.delay() ?? 0);
                cancelFrames = onVideoAdvancing(video, () => { moving = true; });
              }
              session?.sync(reply);
            }, probe ? 16 : 65);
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
            }, 800 + (session?.delay() ?? 0));
          }
        },
        error: () => reject(Error('Preview unavailable')),
      });
    });
    const delay = session?.delay() ?? 0;
    return probe?.timing.result() ?? (delay ? 'Voice delay ' + delay + ' ms' : undefined);
  } finally {
    if (abort) signal.removeEventListener('abort', abort);
    cancelFrames?.();
    window.clearInterval(monitor);
    window.clearTimeout(timeout);
    window.clearTimeout(finish);
    session?.close();
    meter?.close();
    void ctx.close();
    probe?.close();
  }
}
