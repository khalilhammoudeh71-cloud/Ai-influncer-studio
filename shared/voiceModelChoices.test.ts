import assert from 'node:assert/strict';
import test from 'node:test';
import { SPOKEN_CLONE_MODELS, voiceSamplePolicy } from './voiceCloningModels';
import { OTHER_VOICE_CHOICES, SPOKEN_MODEL_CHOICES, spokenModelItems, voiceRouteOptions } from './voiceModelChoices';

test('one model row exposes each working API endpoint exactly once', () => {
  const ids = SPOKEN_MODEL_CHOICES.flatMap(choice => choice.options.map(option => option.model.id));
  assert.deepEqual(ids.sort(), SPOKEN_CLONE_MODELS.map(model => model.id).sort());
  const names = [...spokenModelItems(''), ...OTHER_VOICE_CHOICES].map(item => item.name);
  assert.equal(new Set(names).size, names.length);
  assert.ok(!names.includes('Chatterbox HD Voice Clone'));
  assert.ok(!names.includes('Qwen3-TTS 1.7B Base'));
  for (const {options} of SPOKEN_MODEL_CHOICES) {
    assert.equal(new Set(options.map(option => option.label)).size, options.length);
    assert.equal(new Set(options.map(option => option.model.kind)).size, 1);
  }
  const omni = spokenModelItems('wiro-voice:k2-fsa/omnivoice').find(item => item.name === 'OmniVoice')!;
  assert.equal(omni.provider, 'WaveSpeed / Wiro');
  assert.equal(omni.company, 'Other creators');
});

test('all saved API selections and legacy aliases retain their original route and model label', () => {
  const names = spokenModelItems('').map(item => item.name);
  for (const model of SPOKEN_CLONE_MODELS) {
    for (const id of [model.id, ...model.aliases ?? []]) {
      const items = spokenModelItems(id);
      assert.deepEqual(items.map(item => item.name), names);
      assert.equal(items.filter(item => item.id === model.id).length, 1);
      assert.ok(voiceRouteOptions(id).some(option => option.model === model));
    }
  }
});

test('provider variants share one row and retain provider-specific sample requirements', () => {
  assert.deepEqual(voiceRouteOptions('fal-zonos2').map(option => option.model.id), ['wavespeed:zonos2', 'fal:zonos2']);
  assert.deepEqual(voiceRouteOptions('fal:minimax-clone').map(option => option.model.id), ['minimax-clone', 'fal:minimax-clone']);
  const multilingual = voiceRouteOptions('fal:chatterbox-multilingual');
  assert.deepEqual(multilingual.map(option => option.model.provider), ['Fal', 'Wiro']);
  assert.deepEqual(multilingual.map(option => voiceSamplePolicy(option.model).seconds), [30, 15]);
  assert.equal(voiceRouteOptions('qwen').length, 0);
  assert.equal(voiceRouteOptions('none').length, 0);
});

test('different editions stay selectable and Qwen sizes stay explicit', () => {
  const rows = spokenModelItems('');
  const find = (prefix: string) => rows.filter(item => item.name.startsWith(prefix));
  assert.equal(find('Chatterbox').length, 4);
  assert.equal(find('Hume TADA').length, 2);
  assert.equal(find('VibeVoice').length, 2);
  assert.equal(find('Qwen3-TTS').length, 1);
  assert.deepEqual(voiceRouteOptions('fal:qwen-0.6b').map(option => option.label),
    ['WaveSpeed · size unspecified', 'Fal · 1.7B', 'Fal · 0.6B']);
});
