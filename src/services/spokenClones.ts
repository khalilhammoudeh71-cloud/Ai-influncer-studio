import { isMiniMaxClone, SPOKEN_CLONE_MODELS, voiceCloningModel, voiceSamplePolicy } from '../../shared/voiceCloningModels';
import type { CloneResult } from '../../shared/personaVoiceLifecycle';
import type { Persona } from '../types';
import { cropVoiceReference } from '../utils/audioUtils';
import { api } from './apiService';

// A recording-backed voice has no provider voice ID. Keep the reference and
// its transcript together, including when a persona is restored.
export interface SpokenClone {
  engine: string;
  id: string;
  name: string;
  reference?: string;
  transcript?: string;
  previewUrl?: string;
}

export function cloneSpeech(voice: SpokenClone) {
  return {
    engine: voice.engine, voiceId: voice.id || undefined,
    voiceReference: voice.reference, voiceReferenceText: voice.transcript,
  };
}

export function cloneFields(voice: SpokenClone) {
  return {
    voiceEngine: voice.engine, voiceId: voice.id, voiceName: voice.name,
    voiceSampleUrl: voice.reference || '', voiceReferenceText: voice.transcript || '',
    audioSamples: voice.reference ? [{name: voice.name, base64: voice.reference}] : [],
  };
}

export function savedSpokenClone(persona?: Partial<Persona> | null): SpokenClone | undefined {
  const model = voiceCloningModel(persona?.voiceEngine);
  if (!persona || !model || !SPOKEN_CLONE_MODELS.includes(model)) return;
  const name = persona.voiceName || model.name;
  if (model.kind === 'enrollment') {
    if (persona.voiceId) return {name, id: persona.voiceId, engine: model.id};
    return;
  }
  const reference = persona.audioSamples?.[0]?.base64 || persona.voiceSampleUrl;
  const transcript = persona.voiceReferenceText;
  if (reference && (!model.transcriptRequired || transcript?.trim())) {
    return {name, engine: model.id, id: '', reference, transcript};
  }
}

type Sample = {name: string; base64: string};
export async function prepareSpokenClone(engine: string, name: string, sample: Sample, authorized: boolean,
  transcript = '', retry = false): Promise<{result: CloneResult; voice?: SpokenClone}> {
  const model = SPOKEN_CLONE_MODELS.find(m => m.id === engine);
  if (!model) throw new Error('Choose a spoken voice cloning model.');
  if (!authorized) throw new Error('Confirm you have permission to use this voice.');
  if (model.transcriptRequired && !transcript.trim()) throw new Error('Enter the exact words in the recording.');
  const {seconds} = voiceSamplePolicy(model);
  const audio = await cropVoiceReference(sample, seconds);
  if (audio.cropped && transcript.trim()) throw new Error(`Use up to ${seconds} seconds so the recording matches its transcript.`);
  if (isMiniMaxClone(model.id) && audio.duration < 10) throw new Error('MiniMax needs at least 10 seconds of speech.');
  if (engine === 'wiro-voice:resemble-ai/chatterbox-turbo' && audio.duration <= 5) throw new Error('Use more than 5 seconds of speech for Chatterbox Turbo.');
  const text = 'Hello. This is a short preview of the voice you selected.';
  if (model.kind === 'reference') {
    const voice = {name, engine, id: '', reference: audio.base64, transcript: transcript.trim()};
    const {audioUrl} = await api.voice.generateSpeech({...cloneSpeech(voice), text, isPreview: true});
    if (!audioUrl) throw new Error('The model returned no audio preview.');
    return {
      result: {name, engine, status: 'ready', id: 'preview:' + crypto.randomUUID(), audioUrl},
      voice: {...voice, previewUrl: audioUrl},
    };
  }
  const result = engine === 'elevenlabs'
    ? await api.voice.cloneVoice(name, 'Voice Studio', audio.base64, authorized, retry)
    : engine === 'grok-tts'
      ? await api.voice.createGrokClone(name, audio.base64, authorized, retry)
      : await api.voice.cloneWithModel({engine, name, reference: audio.base64, text, speakerAuthorized: authorized, retryRejected: retry});
  return {result, voice: enrolledVoice(engine, result)};
}

export async function checkSpokenClone(engine: string, id: string) {
  const result = engine === 'elevenlabs' ? await api.voice.cloneStatus(id)
    : engine === 'grok-tts' ? await api.voice.grokCloneStatus(id)
    : await api.voice.modelCloneStatus(id);
  return {result, voice: enrolledVoice(engine, result)};
}

function enrolledVoice(engine: string, result: CloneResult): SpokenClone | undefined {
  if (result.status !== 'ready') return;
  if (!result.voiceId) throw new Error('The provider returned no voice ID.');
  return {name: result.name, id: result.voiceId, engine, previewUrl: result.audioUrl};
}
