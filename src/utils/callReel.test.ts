import { test } from 'node:test';
import assert from 'node:assert/strict';
import { voiceCalls, captions, subtitles, cutTake, highlights } from './callReel';
import { recordedLines, type ReelLine } from '../../shared/callReel';
import { planScene, sampleRate, mixSamples } from './conversationTimeline';
import type { ConversationRecord } from './conversationContinuity';

const msg = (id: string, content: string, options: Partial<ConversationRecord> = {}): ConversationRecord => ({
  type: 'text',
  role: 'persona',
  source: 'voice',
  id,
  content,
  timestamp: new Date(Number(id) * 1000),
  ...options,
});
const line = (text: string, speaker = 0): ReelLine => ({ text, speaker, timing: 'flow' });
test('saved calls are newest first, separate back-to-back sessions and omit unrelated chat, actions and incomplete replies', () => {
  const calls = voiceCalls([
    msg('1', 'Do you remember?', { role: 'user', callId: 'a' }),
    msg('2', '[warm] Yes! [laughs]', { callId: 'a' }),
    msg('3', 'Private text', { source: 'text' }),
    msg('4', 'Turn one', { callId: 'b', source: 'text', role: 'user' }),
    msg('5', 'I...\n[Voice reply interrupted; some text may not have played.]', { callId: 'b' }),
    msg('6', '[gentle] Hello', { callId: 'b' }),
    msg('7', 'https://localhost/', { type: 'image' }),
    msg('8', 'Status', { reelExclude: true }),
    msg('9', 'System', { source: 'system' }),
  ]);
  assert.deepEqual(
    calls.map((c) => c.lines),
    [
      [line('Turn one', 1), line('Hello')],
      [line('Do you remember?', 1), line('Yes!')],
    ]
  );
});
test('untagged voice history splits on gaps, text and hosted session prefixes', () => {
  const calls = voiceCalls([
    msg('1', 'Hi'),
    msg('2', 'I am here'),
    msg('500', 'Later'),
    msg('501', 'Typed', { source: 'text' }),
    msg('502', 'New'),
    msg('503', 'What?', { id: '123456789-user-1', role: 'user' }),
    msg('504', 'Yes', { id: '123456789-model-2' }),
  ]);
  assert.deepEqual(
    calls.map((c) => c.lines.length),
    [2, 1, 1, 2]
  );
});
test('short calls stay intact, suggested cuts are complete, ordered and disjoint', () => {
  const lines = Array.from({ length: 36 }, (_, i) =>
    line(i % 2 ? 'The joke was on me!' : 'What happened at the train station?', i % 2)
  );
  const short = highlights(lines.slice(0, 4), 30);
  assert.deepEqual(
    short.map((c) => [c.start, c.end]),
    [[0, 3]]
  );
  const picks = highlights(lines, 15);
  assert.equal(picks.length, 3);
  const used = new Set();
  for (const p of picks) {
    assert.ok(p.length <= 18 && p.start < p.end);
    for (let i = p.start; i <= p.end; i++) {
      assert.ok(!used.has(i));
      used.add(i);
    }
  }
});
test('recording transcription ignores noise and malformed words, handles spacing and multiple languages', () => {
  const word = (text: string, start: number, speaker_id = 'private') => ({
    type: 'word',
    speaker_id,
    start,
    end: start + 0.22,
    text,
  });
  const lines = recordedLines(
    [
      null,
      { type: 'audio_event', text: 'noise' },
      word('Where', 0),
      { type: 'spacing' },
      word('now?', 0.3),
      word('هنا', 0.6, 'caller'),
      word('!', 0.85, 'caller'),
      word('end', 2),
      word('ignore', 20),
      word('invalid', NaN),
    ],
    2.12
  );
  assert.deepEqual(
    lines.map((l) => l.text),
    ['Where now?', 'هنا!', 'end']
  );
  assert.deepEqual(
    lines.map((l) => l.speaker),
    [0, 1, 0]
  );
  assert.equal(lines[2].end, 2.12);
  assert.ok(!JSON.stringify(lines).includes('private'));
});
test('off-camera caller is audible only in the final mix, silent during the portrait animation', () => {
  const raw = new Float32Array(2 * sampleRate).fill(0.25);
  raw.fill(0.5, sampleRate);
  const lines = [
    { ...line('Question', 1), start: 0, end: 1 },
    { ...line('Answer'), start: 1, end: 2 },
  ];
  const takes = lines.map((l) => cutTake(raw, l));
  const plan = planScene(
    lines,
    takes.map((t) => t.length),
    2
  );
  const host = mixSamples(plan, takes, 0),
    mix = mixSamples(plan, takes);
  const indexes = plan.cues.map((c) => Math.round((c.start + 0.5) * sampleRate));
  assert.equal(host[indexes[0]], 0);
  assert.equal(mix[indexes[0]], 0.25);
  assert.equal(host[indexes[1]], 0.5);
  assert.equal(raw[0], 0.25);
  assert.equal(takes[0][0], 0);
  assert.throws(() => cutTake(raw, { ...line('Fail'), start: NaN, end: 1 }));
  assert.throws(() => cutTake(raw, { ...line('Fail'), start: 2, end: 3 }));
});
test('visual captions and SRT use the same sample clock and do not overlap', () => {
  const plan = planScene(
    [
      line('This very long caption should be split across short phrases.'),
      { ...line('I agree.', 1), timing: 'interrupt' },
    ],
    [3 * sampleRate, sampleRate],
    2
  );
  const cues = captions(plan);
  assert.ok(cues.length > 2);
  for (const [i, c] of cues.entries()) {
    assert.ok(c.end > c.start && c.text.length <= 30);
    if (i) assert.ok(c.start >= cues[i - 1].end - 1e-9);
  }
  assert.match(subtitles(plan), /^1\n00:00:00,250 --> /);
  assert.match(subtitles(plan), /I agree\.\n$/);
});
