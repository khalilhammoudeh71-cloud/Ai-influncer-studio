import test from 'node:test';
import assert from 'node:assert/strict';
import { agentRequestRoute, productionConflict, verifyMediaOutput, repeatedEditPreferences } from './agentIntelligence';

test('holds explicit voiceover timing conflicts without treating revision history as current instructions', () => {
  assert.match(productionConflict('Make a 15-second reel with a 90-word voiceover') || '', /shorten|longer/i);
  assert.equal(productionConflict('Make a 30-second video with a 60-word voiceover'), undefined);
  assert.equal(productionConflict('Analyze why a 15-second reel with a 90-word voiceover feels rushed'), undefined);
});

test('chooses video evidence for pace and retention data for performance', () => {
  assert.equal(agentRequestRoute('Why does this reel feel slow?'), 'video-review');
  assert.equal(agentRequestRoute('Why did this reel underperform?'), 'performance');
  assert.equal(agentRequestRoute('Make the next reel punchier'), 'chat');
});

test('verifies actual duration and framing independently', () => {
  const checks = verifyMediaOutput({ duration: 15, aspectRatio: '9:16' }, { duration: 17, width: 1080, height: 1920 });
  assert.deepEqual(checks.map(check => [check.label, check.passed]), [['Runtime', false], ['Aspect ratio', true]]);
  assert.deepEqual(verifyMediaOutput({}, { width: 1080, height: 1920 }), []);
});

test('suggests preferences from repeated user edits and includes both source examples', () => {
  const changes = repeatedEditPreferences([
    { role: 'user', content: 'Make the opening hook shorter.' },
    { role: 'model', content: 'Make the opening hook shorter.' },
    { role: 'user', content: 'Please shorten the hook on this version.' },
  ]);
  assert.equal(changes[0]?.examples.length, 2);
  assert.equal(changes[0]?.id, 'short-hooks');
  assert.deepEqual(repeatedEditPreferences([{ role: 'user', content: 'Do not shorten the hook.' }]), []);
});
