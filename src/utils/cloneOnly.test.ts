import test from 'node:test';
import assert from 'node:assert/strict';
import { allowsCall, cloneOnlyKey } from './cloneOnly';
test('clone only blocks unverifiable voices and keeps preferences per persona', () => {
  assert.notEqual(cloneOnlyKey('a'), cloneOnlyKey('b'));
  for (const name of ['openai','gemini','elevenlabs','hume','unknown']) {
    assert.equal(allowsCall(true, name), false);
    assert.equal(allowsCall(false, name), true);
  }
  for (const name of ['grok','qwen']) assert.ok(allowsCall(true, name));
});
