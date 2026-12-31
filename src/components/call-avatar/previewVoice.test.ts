import test from 'node:test';
import assert from 'node:assert/strict';
import type { Persona } from '../../types';
import { savedPreviewVoice, sampleVoice, checkedPreviewAudio, PreviewVoiceError } from './previewVoice';

const saved = {
  id: 'demo', name: 'Demo', voiceEngine: 'elevenlabs', voiceId: 'abc12345678901234567',
  elevenLabsSpeechModel: 'eleven_multilingual_v2', voiceStability: 67, voiceLikeness: 88,
  voiceSpeakingSpeed: 1.05, voiceSampleUrl: 'private audio', referenceImage: 'private portrait',
} as Persona;

test('live preview keeps the persona voice and its delivery settings without including private media', () => {
  const voice = savedPreviewVoice(saved)!;
  assert.equal(voice.voiceId, saved.voiceId);
  assert.equal(voice.model, saved.elevenLabsSpeechModel);
  assert.equal(voice.settings?.id, saved.id);
  assert.equal(voice.settings?.voiceLikeness, 88);
  assert.equal(voice.settings?.voiceStability, 67);
  assert.equal(voice.settings?.voiceSpeakingSpeed, 1.05);
  assert.equal(voice.settings?.referenceImage, undefined);
  assert.equal(voice.settings?.voiceSampleUrl, undefined);
  assert.equal(checkedPreviewAudio(voice, {voiceId: saved.voiceId, audioUrl: 'ok'}), 'ok');
});

test('a missing or substituted voice cannot start a paid avatar session', () => {
  const voice = savedPreviewVoice(saved)!;
  for (const voiceId of [undefined, sampleVoice.voiceId, 'wrong']) {
    assert.throws(() => checkedPreviewAudio(voice, {voiceId, audioUrl: 'audio'}), PreviewVoiceError);
  }
  assert.equal(savedPreviewVoice({...saved, voiceId: ''}), undefined);
  assert.equal(savedPreviewVoice({...saved, id: 'empty'}), undefined);
  assert.equal(savedPreviewVoice(undefined), undefined);
});

test('Grok and legacy saved voices use the call provider selected by the persona', () => {
  const grok = savedPreviewVoice({...saved, voiceEngine: 'grok-tts', voiceId: 'custom-grok'})!;
  assert.equal(grok.voiceId, 'custom-grok');
  assert.equal(grok.model, 'grok-tts');
  assert.deepEqual(grok.settings, {id: 'demo'});
  assert.equal(savedPreviewVoice({...saved, voiceEngine: undefined})?.voiceId, saved.voiceId);
});
