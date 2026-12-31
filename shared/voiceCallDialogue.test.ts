import test from 'node:test';
import assert from 'node:assert/strict';
import { voiceCallDialogue } from './voiceCallDialogue';

test('call language overrides saved conversation language without changing persona settings', () => {
  const persona = { name: 'Fixture', personalityTraits: ['Witty'], personalitySettings: { language: 'en', dialect: 'egyptian', primary: 'Witty' } };
  const before = JSON.stringify(persona);
  const arabic = voiceCallDialogue(persona, { mode: 'arabic', dialect: 'levantine' });
  assert.match(arabic, /Begin and primarily converse in Arabic/);
  assert.doesNotMatch(arabic, /Preferred conversation language: English|Use Egyptian/);
  assert.match(arabic, /Primary trait: Witty/);
  const english = voiceCallDialogue({ ...persona, personalitySettings: { ...persona.personalitySettings, language: 'ar' } }, { mode: 'english' });
  assert.match(english, /Begin and primarily converse in English/);
  assert.doesNotMatch(english, /Preferred conversation language: Arabic/);
  const fixedLanguage = voiceCallDialogue(persona, { mode: 'arabic', allowLanguageSwitching: false });
  assert.doesNotMatch(fixedLanguage, /Follow an explicit request to switch/);
  assert.equal(JSON.stringify(persona), before);
});

test('Qwen expression overrides inferred pace while retaining identity and authored direction', () => {
  const p = { name: 'Test', voicePrompt: 'Speak with warmth.', personalityTraits: ['Intimate'], personalitySettings: { primary: 'Intimate', voiceEnabled: true } };
  const choice = { expression: 'Expressive' };
  const result = voiceCallDialogue(p, choice, 'qwen');
  assert.match(result, /brisk conversational/);
  assert.match(result, /Speak with warmth/);
  assert.doesNotMatch(result, /Personality delivery:/);
  assert.match(voiceCallDialogue(p, {}, 'qwen'), /Personality delivery:/);
  assert.match(voiceCallDialogue(p, choice), /Personality delivery:/);
});

test('quick pacing is opt-in and scoped to Qwen', () => {
  const prefs = { quickQwen: true, expression: 'Expressive' };
  assert.match(voiceCallDialogue({}, prefs, 'qwen'), /Quick replies/);
  assert.doesNotMatch(voiceCallDialogue({}, prefs), /Quick replies/);
  assert.doesNotMatch(voiceCallDialogue({}, {quickQwen:'false'}, 'qwen'), /Quick replies/);
});

test('persona calls adapt without carrying a stale mood into the next conversation', () => {
  for (const provider of [undefined, 'qwen'] as const) {
    const text = voiceCallDialogue({name:'Fixture'}, {expression:'Playful'}, provider);
    assert.match(text, /latest explicit correction/);
    assert.match(text, /Past feelings belong/);
    assert.match(text, /vary the opening/);
    assert.match(text, /brief genuine chuckle/);
    assert.equal(text.split('smiling tone').length, 2);
  }
  assert.doesNotMatch(voiceCallDialogue(null, {expression:'Playful'}), /smiling tone|brief genuine chuckle/);
  assert.doesNotMatch(voiceCallDialogue({name:'Fixture'}, {quickQwen:true,expression:'Expressive'}, 'qwen'), /slow down for comfort/);
});

test('both hosted call types get responsive delivery guidance only for video', () => {
  for (const persona of [undefined,{name:'Test'}]) {
    assert.match(voiceCallDialogue(persona, {videoCall:true}), /Match vocal expression/);
    assert.doesNotMatch(voiceCallDialogue(persona, {}), /Match vocal expression/);
  }
});
