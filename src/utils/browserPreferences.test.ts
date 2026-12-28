import assert from 'node:assert/strict';
import test from 'node:test';
import { readVoiceSetting, saveVoiceSetting, tryBrowserWrite } from './browserPreferences';

test('Venice remains selected when storage fills and a later choice persists after recovery', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const key = 'agent_voice_llm';
  const values = new Map([[key, 'grok']]);
  let full = true;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (k: string) => values.get(k) ?? null,
    setItem(k: string, value: string) {
      if (full) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
      values.set(k, value);
    },
  } });
  try {
    assert.equal(saveVoiceSetting(key, 'venice'), false);
    assert.equal(readVoiceSetting(key), 'venice');
    assert.equal(values.get(key), 'grok');
    full = false;
    assert.equal(saveVoiceSetting(key, 'gemini'), true);
    assert.equal(values.get(key), 'gemini');
    assert.equal(readVoiceSetting(key), 'gemini');
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('optional writes tolerate storage errors and surface unrelated failures', () => {
  assert.equal(tryBrowserWrite(() => { throw new DOMException('', 'QuotaExceededError'); }), false);
  assert.throws(() => tryBrowserWrite(() => { throw new TypeError(); }), TypeError);
});
