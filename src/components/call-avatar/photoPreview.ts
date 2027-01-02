import { speechLeadIn } from './voiceDelay';
import { api } from '../../services/apiService';
import { getActiveStorageUserId } from '../../utils/accountStorage';
import { connectReply } from '../../utils/avatarPlayback';
import { startVideo } from './liveVideo';
import { readPortrait } from './portrait';
import { ReplyMeter } from './replyAudio';
import { onVideoAdvancing } from './videoReady';
import { previewTiming } from './previewTiming';
import { LipSyncCheck, offsetLabel } from './lipSync';
import { MouthStart } from './mouthStart';
import { bufferGreeting } from './greetingReplay';
import { observeAudio, delayReport } from './previewAudio';
import { playbackDelay, watchDelay, readSyncMode, readPictureDelay } from './voiceDelaySetting';
import { checkedPreviewAudio, PreviewVoiceError, type PreviewVoice } from './previewVoice';

async function greeting(voice: PreviewVoice, signal: AbortSignal, long: boolean) {
  const { voiceId, language, model, settings } = voice;
  const passage = language === 'ar'
    ? 'صباح الخير! تعال نمشي مع بعض في السوق قبل ما تبدأ الزحمة. شوف البرتقال والتفاح الأخضر. في خبز طازج من الفرن، وريحة القهوة تملأ المكان. خلينا نوقف شوي. سامع صوت الماء؟ على الطرف الثاني من الجسر، في ثلاثة قوارب صغيرة. واحد، اثنين، ثلاثة. بعد ما نشرب القهوة نقدر نمشي للحديقة، ونقعد تحت الشجرة الكبيرة. قبل ما نمشي، ذكّرني آخذ معي الخريطة وزجاجة الماء. أشوفك عند المظلة البنفسجية الساعة خمسة وربع.'
    : 'Good morning! Let’s take a walk through the market before the morning rush. Look at those bright oranges and small green apples. The baker is opening the door. Now pause. Can you hear the bells? A bicycle passes, and the street falls quiet again. By the bridge, I see three blue boats. One, two, three. We could buy some bread and have a picnic by the water. Please bring a bottle of water and a map. Meet me by the big purple umbrella at a quarter past five.';
  const text = long ? passage : language === 'ar'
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
  long = false,
  progress?: (message: string, ms: number) => void,
) {
  const check = () => {
    signal.throwIfAborted();
    if (getActiveStorageUserId() !== owner) throw Error('Account changed');
  };
  check();
  const { image } = await readPortrait(url, signal);
  check();
  const audioUrl = await greeting(voice, signal, long);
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
  let replay: ReturnType<typeof bufferGreeting>;
  let observer: ReturnType<typeof observeAudio> | undefined;
  let stopWatching: (() => void) | undefined;
  let initial = 0, changed = false, closed = false;
  const mode = readSyncMode();
  const automatic = mode === 'adaptive';
  let firstDelay: number | undefined;
  let stalls = 0;
  let detectedOpening: number | undefined;
  const gate = new MouthStart(ms => {
    if (changed || !session) return;
    const actual = Math.max(initial, ms);
    session.adjust(actual);
    if (gate.waiting) progress?.('Waiting for lip movement…', initial);
    else {
      firstDelay = actual;
      progress?.('Playing · ' + actual + ' ms', actual);
    }
  }, ms => {
    detectedOpening = ms;
    sync.settleOpening(ms);
  });
  const sync = new LipSyncCheck(automatic ? {
    leadIn: speechLeadIn, measuredLeadIn: 0,
    current: () => session?.delay() ?? initial,
    apply: ms => {
      if (!changed && !gate.waiting) {
        session?.adjust(ms);
        const actual = session?.delay() ?? ms;
        progress?.('Auto sync · ' + offsetLabel(actual), actual);
      }
    },
    observed: estimate => {
      if (!changed && !gate.waiting && session) {
        const difference = estimate - session.delay();
        const label = Math.abs(difference) < 30 ? 'Estimated gap under 30 ms'
          : 'Voice ~' + Math.abs(difference) + ' ms ' + (difference > 0 ? 'early' : 'late');
        progress?.(label, session.delay());
      }
    },
  } : undefined);
  try {
    await ctx.resume();
    const speech = await ctx.decodeAudioData(bytes);
    check();
    if (automatic || (long && mode !== 'phrase')) probe = await previewTiming(video, (time, aperture, queuedMs) => {
      gate.frame(time, aperture);
      sync.opening(time, aperture, queuedMs);
    }, () => gate.waiting, signal).catch(() => undefined);
    check();
    const sources = new Set<AudioBufferSourceNode>();
    const reply = { sources };
    const route = meter = new ReplyMeter();
    const interrupted = await new Promise<boolean>((resolve, reject) => {
      let heard = false, moving = false, sent = false;
      // Preserve a usable local replay if the service drops before its
      // final acknowledgement. Explicit cancellation still discards it.
      const disconnected = (message: string) => {
        if (sent && heard && moving && replay) resolve(true);
        else reject(Error(message));
      };
      abort = () => reject(Error('Preview cancelled'));
      signal.addEventListener('abort', abort, { once: true });
      timeout = window.setTimeout(() => disconnected('Preview timed out'), 46000 + speech.duration * 1000);
      session = startVideo({
        checkPhrases: long,
        onPhraseDelay: ms => progress?.('Phrase sync · ' + offsetLabel(ms), ms),
        photo: image, video, previewContext: ctx, meter: route, output: () => reply,
        ready() {
          try {
            check();
            const path = session?.path();
            // On original timing the video already plays the audio. This
            // passive meter checks for speech without a second speaker.
            const input = path?.input ?? ctx.createMediaStreamSource(session!.stream);
            observer = observeAudio(input, path?.output ?? input, (time, level) => {
              if (session && session.stalls !== stalls) {
                stalls = session.stalls;
                sync.afterStall();
                detectedOpening = undefined;
              }
              gate.sample(performance.now(), level, time);
              if (session?.stalled) return;
              sync.level(time, level);
            });
            replay = bufferGreeting(session!.stream);
            initial = playbackDelay();
            stopWatching = watchDelay(() => {
              gate.cancel();
              changed = true;
              probe?.close();
            });
            session?.onReply(() => {
              if (automatic && !changed && !sent && probe) gate.arm(performance.now());
            });
            probe?.start();
            monitor = window.setInterval(() => {
              const at = observer?.sample();
              if (at !== undefined) {
                heard = true;
                if (probe) probe.timing.sound = at;
                cancelFrames = onVideoAdvancing(video, () => { moving = true; });
              }
              session?.sync(reply);
            }, 16);
            onLive();
            const node = ctx.createBufferSource();
            node.buffer = speech;
            sources.add(node);
            connectReply(sources, node, ctx.destination);
            node.onended = () => sources.delete(node);
            // Leave the bridge a short silent lead-in even in fixed mode.
            // Otherwise the first syllable can finish before it starts pulling.
            const earliest = ctx.currentTime + .32;
            const play = () => {
              if (!signal.aborted && !closed) node.start(Math.max(earliest, ctx.currentTime));
            };
            if (probe) void probe.resting.then(play).catch(reject);
            else play();
          } catch (error) { reject(error); }
        },
        playing(active) {
          if (active) sent = true;
          window.clearTimeout(finish);
          if (sent && !active) {
            finish = window.setTimeout(() => {
              if (!sources.size && heard && moving) resolve(false);
              else if (!sources.size) reject(Error('Missing sound or video'));
            }, 800 + Math.abs(session?.delay() ?? 0));
          }
        },
        error: disconnected,
      });
    });
    check();
    const report = changed ? 'Timing changed during playback'
      : mode === 'original' ? 'Original timing'
      : readPictureDelay() ? session?.pictureReport()
      : (automatic ? 'Initial ' : '') + delayReport(observer?.measured(), firstDelay ?? initial);
    const phraseResult = !changed && session?.phraseResult();
    const clip = replay?.finish();
    session?.close();
    if (interrupted) {
      const recorded = await clip;
      check();
      if (!recorded) throw Error('No replay available');
      return { interrupted: true, greeting: { clip: recorded }, report: 'You can replay the captured portion for free.' };
    }
    const onset = new URLSearchParams(location.search).get('avatarTiming') === '1' && probe?.timing.result();
    // Missing video cannot establish a reusable voice offset.
    const result = probe && !changed && !stalls ? sync.result() : undefined;
    const recorded = await clip;
    check();
    const estimatedDelay = result?.suggested ?? (!changed && !stalls ? detectedOpening : undefined);
    const delivery = stalls ? (stalls === 1 ? '1 video stall' : stalls + ' video stalls') + ' detected' : undefined;
    return {
      greeting: recorded ? { clip: recorded, estimatedDelay } : undefined,
      report: [report, delivery, onset].filter(Boolean).join(' · '),
      sync: long ? phraseResult || result : undefined,
    };
  } finally {
    closed = true;
    if (abort) signal.removeEventListener('abort', abort);
    stopWatching?.();
    observer?.close();
    replay?.stop();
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
