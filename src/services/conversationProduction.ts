import type { Persona } from '../types';
import { parseDialogue, type SceneBrief, type Turn } from '../../shared/conversation';
import { avatarAudioError, INFINITE_HD } from '../../shared/avatarModels';
import { accountSessionStorage, getActiveStorageUserId } from '../utils/accountStorage';
import { audioBufferToWavBlob } from '../utils/audioUtils';
import { mono } from '../utils/voiceMedia';
import { portraitKey, portraitOptions } from '../utils/avatarPortrait';
import { mixSamples, planScene, sampleRate } from '../utils/conversationTimeline';
import { checkConversationVideo, composeConversation, type Shot } from '../utils/conversationVideo';
import { api } from './apiService';
import { authFetch, TTS_VOICES } from './imageService';
import { savedSpokenClone, cloneSpeech } from './spokenClones';
import { createTalkingAvatarJob, getMediaJob, runMediaJob, waitForMediaJob } from './mediaJobService';
import {
  prepareWorkspaceValueForStorage,
  resolvePortraitUrl,
  resolveWorkspaceValueFromStorage,
  isWorkspaceMediaReference,
  uploadWorkspaceVideo,
} from './workspaceMediaService';

export type Actor = { person: Persona; voice: string; offCamera?: boolean; photo?: string };
export const stockVoices = TTS_VOICES.filter((v) => v.engine === 'gemini' || v.engine === 'openai');

export function portrait(person: Persona) {
  return (
    portraitOptions([person.avatar, person.referenceImage, ...(person.additionalReferenceImages || [])])[0] ||
    ''
  );
}

export function savedVoice(person: Persona) {
  const clone = savedSpokenClone(person);
  if (clone) return cloneSpeech(clone);
  const { voiceId, voiceEngine } = person;
  if (!voiceId) return;
  if (voiceEngine && /^(gemini|openai|openai:tts|heygen|venice:.+)$/.test(voiceEngine)) {
    return { engine: voiceEngine, voiceId };
  }
  if ((!voiceEngine && /^[a-zA-Z0-9]{18,24}$/.test(voiceId)) || voiceEngine?.startsWith('eleven')) {
    return { engine: 'elevenlabs', voiceId };
  }
}

export function speechInput({ person, voice }: Actor, text: string) {
  const stock = stockVoices.find((v) => v.id === voice);
  const chosen =
    voice === 'saved' ? savedVoice(person) : stock && { engine: stock.engine, voiceId: stock.id };
  if (!chosen) throw Error('Choose an available voice for ' + person.name + '.');
  const {
    id,
    voiceStability,
    voiceLikeness,
    voiceStyleExaggeration,
    voiceSpeakingSpeed,
    elevenLabsLanguageOverride,
    elevenLabsSpeakerBoost,
    elevenLabsPronunciationDictionaries,
  } = person;
  const eleven = chosen.engine === 'elevenlabs';
  const speechModel = eleven
    ? person.elevenLabsSpeechModel ||
      (person.voiceEngine?.startsWith('eleven_') ? person.voiceEngine : undefined)
    : undefined;
  const activePersona = eleven
    ? {
        id,
        voiceStability,
        voiceLikeness,
        voiceStyleExaggeration,
        voiceSpeakingSpeed,
        elevenLabsLanguageOverride,
        elevenLabsSpeakerBoost,
        elevenLabsPronunciationDictionaries,
        studioConversation: speechModel === 'eleven_v3_conversational',
      }
    : { id };
  return { ...chosen, activePersona, speechModel, text: text.trim() };
}

export async function draftConversation(brief: SceneBrief, signal: AbortSignal) {
  const response = await authFetch('/api/conversation/script', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(brief),
    signal,
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || 'Could not draft this scene.');
  return parseDialogue(data, brief);
}

function buffer(samples: Float32Array) {
  const audio = new AudioBuffer({ length: samples.length, numberOfChannels: 1, sampleRate });
  audio.getChannelData(0).set(samples);
  return audio;
}

async function keyFor(value: unknown) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const key = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return 'conversation_v1_' + Array.from(key, (x) => x.toString(16).padStart(2, '0')).join('');
}

export function assembleReading(lines: Turn[], takes: Float32Array[], castSize: number) {
  const plan = planScene(
    lines,
    takes.map((t) => t.length),
    castSize
  );
  const mix = buffer(mixSamples(plan, takes));
  return { plan, mix, takes, wav: audioBufferToWavBlob(mix) };
}

type Progress = (message: string) => void;

// Leaving the editor stops orchestration. A submitted job still belongs to Jobs.
function observeJob<T>(pending: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const stop = () => reject(signal.reason);
    signal.addEventListener('abort', stop, { once: true });
    pending.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop));
    if (signal.aborted) stop();
  });
}

// Keep only private object references and job IDs in account-scoped session storage.
// A layout change or interrupted export can reuse an existing paid performance.
export class ConversationProduction {
  private readonly owner = getActiveStorageUserId();
  private audio = new Map<string, string>();
  private jobs = new Map<string, string>();
  private check(signal: AbortSignal) {
    signal.throwIfAborted();
    if (getActiveStorageUserId() !== this.owner) throw Error('Account changed. Reopen this scene.');
  }
  private remember(key: string, value: string) {
    if (getActiveStorageUserId() !== this.owner) return;
    try {
      accountSessionStorage.setItem(key, value);
    } catch {
      /* Memory cache is still usable. */
    }
  }
  async read(actors: Actor[], lines: (Turn & { take?: string })[], progress: Progress, signal: AbortSignal) {
    const requests = lines.map((line) => speechInput(actors[line.speaker], line.text));
    const keys = await Promise.all(
      requests.map((req, i) => keyFor([req, actors[lines[i].speaker].person.voiceRevision, lines[i].take]))
    );
    const takes: Float32Array[] = [];
    for (const [i, request] of requests.entries()) {
      this.check(signal);
      const key = keys[i];
      progress(
        'Voicing line ' + (i + 1) + ' of ' + lines.length + ' · ' + actors[lines[i].speaker].person.name
      );
      let src = this.audio.get(key) || accountSessionStorage.getItem(key);
      if (!src) {
        src = (await api.voice.generateSpeech(request, { signal })).audioUrl;
        if (!src) throw Error('No speech returned on line ' + (i + 1) + '.');
        this.audio.set(key, src);
        this.check(signal);
        try {
          const ref = await prepareWorkspaceValueForStorage(src);
          if (isWorkspaceMediaReference(ref)) this.remember(key, ref);
        } catch {
          /* A storage outage should not discard a paid line in memory. */
        }
      }
      this.check(signal);
      const response = await fetch(await resolveWorkspaceValueFromStorage(src), { signal });
      if (!response.ok) throw Error('Could not load the recording for line ' + (i + 1) + '.');
      const decoded = await new OfflineAudioContext(1, 1, sampleRate).decodeAudioData(
        await response.arrayBuffer()
      );
      const take = (await mono(decoded, sampleRate)).getChannelData(0);
      if (!take.some((n) => Math.abs(n) > 0.001)) {
        this.audio.delete(key);
        this.remember(key, '');
        throw Error('Line ' + (i + 1) + ' was silent. Try another take or voice.');
      }
      takes.push(take);
    }
    return assembleReading(lines, takes, actors.length);
  }

  async film(actors: Actor[], scene: Reading, shot: Shot, progress: Progress, signal: AbortSignal) {
    const { plan, takes, mix } = scene;
    const issue = avatarAudioError(INFINITE_HD, plan.duration);
    if (issue) throw Error(issue);
    await checkConversationVideo(shot.format);
    const clips: (Blob | HTMLImageElement)[] = [];
    const visible = actors.map((a, i) => i).filter((i) => !actors[i].offCamera);
    if (!visible.length) throw Error('Choose a speaker to show on camera.');
    for (const [position, i] of visible.entries()) {
      const { person } = actors[i];
      this.check(signal);
      progress('Preparing ' + person.name + ' · ' + (position + 1) + ' of ' + visible.length);
      const photo = actors[i].photo || portrait(person);
      if (!photo) throw Error('Add a portrait for ' + person.name + '.');
      if (shot.stills) {
        const still = new Image();
        still.crossOrigin = 'anonymous';
        still.src = await resolvePortraitUrl(photo);
        await still.decode().catch(() => {
          throw Error('Could not open the photo for ' + person.name + '. Choose another photo.');
        });
        clips.push(still);
        continue;
      }
      const isolated = buffer(mixSamples(plan, takes, i));
      // Keep a single voice track under the private audio upload limit without cutting a long call.
      const track = audioBufferToWavBlob(
        isolated.length * 2 + 44 > 20 * 1024 * 1024 ? await mono(isolated, 16000) : isolated
      );
      const digest = Array.from(
        new Uint8Array(await crypto.subtle.digest('SHA-256', await track.arrayBuffer()))
      );
      const key = await keyFor([INFINITE_HD, person.id, portraitKey(photo), digest]);
      const saved = this.jobs.get(key) || accountSessionStorage.getItem(key);
      let job;
      if (saved) {
        progress('Opening ' + person.name + '’s performance…');
        job = await getMediaJob(saved);
      } else {
        const wav = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(Error('Could not read the voice track.'));
          reader.readAsDataURL(track);
        });
        this.check(signal);
        job = await createTalkingAvatarJob(person.id, {
          personaId: person.id,
          requestMode: 'studio',
          model: INFINITE_HD,
          engine: 'wavespeed',
          expression: 'conversation',
          portraitImage: await resolvePortraitUrl(photo),
          audioUrl: wav,
          script: plan.cues
            .filter((c) => c.speaker === i)
            .map((c) => c.text)
            .join(' '),
        });
        this.jobs.set(key, job.id);
        this.remember(key, job.id);
      }
      this.check(signal);
      progress('Animating ' + person.name + ' · ' + (position + 1) + ' of ' + visible.length);
      try {
        if (job.status === 'queued') job = await observeJob(runMediaJob(job.id), signal);
        else if (job.status !== 'succeeded') job = await observeJob(waitForMediaJob(job.id, job), signal);
      } catch (error) {
        this.check(signal);
        const current = await getMediaJob(job.id).catch(() => null);
        if (current?.status === 'failed' || current?.status === 'canceled') {
          this.jobs.delete(key);
          this.remember(key, '');
        }
        throw error;
      }
      this.check(signal);
      if (!job.result?.url) throw Error('No video for ' + person.name + '. Check Jobs.');
      const response = await fetch(await resolveWorkspaceValueFromStorage(job.result.url), { signal });
      if (!response.ok) throw Error('Could not open the performance for ' + person.name + '.');
      clips.push(await response.blob());
    }
    this.check(signal);
    return composeConversation(
      clips,
      visible.map((i) => actors[i].person.name),
      plan,
      mix,
      { ...shot, visible },
      (n) => progress('Exporting MP4 · ' + n + '%'),
      signal
    );
  }
}

export type Reading = Awaited<ReturnType<ConversationProduction['read']>>;

export async function saveConversation(
  video: Blob,
  cast: Actor[],
  title: string,
  model = 'Multi-Person Conversation'
) {
  const url = await uploadWorkspaceVideo(video);
  const result = await api.images.create(cast[0].person.id, {
    id: 'conversation-' + crypto.randomUUID(),
    url,
    timestamp: Date.now(),
    mediaType: 'video',
    model,
    prompt: title || cast.map((a) => a.person.name).join(' · '),
  });
  window.dispatchEvent(new Event('studio-library-changed'));
  return result;
}
