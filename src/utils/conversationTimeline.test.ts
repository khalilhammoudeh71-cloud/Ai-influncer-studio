import test from 'node:test';
import assert from 'node:assert/strict';
import { frameAt, panel, planScene, mixSamples, sampleRate, fps } from './conversationTimeline';
import { briefSchema, dialoguePrompt, parseDialogue, type Turn } from '../../shared/conversation';

const line = (speaker: number, timing: Turn['timing'] = 'flow'): Turn => ({ speaker, text: 'Hi', timing });
const sec = sampleRate;
const brief = briefSchema.parse({
  cast: ['Ada', 'Lulu'].map((name) => ({
    name,
    traits: 'warm',
    tone: 'sharp',
    bio: 'Baker',
    voiceId: 'secret',
  })),
  style: 'Comedy',
  topic: 'The cake',
  turns: 4,
});
test('dialogue keeps speaker roles, strips private data and rejects partial or unknown turns', () => {
  const lines = [line(0), line(1), line(0), line(1)];
  assert.match(dialoguePrompt(brief), /Lulu/);
  assert.doesNotMatch(dialoguePrompt(brief), /secret/);
  assert.deepEqual(parseDialogue({ lines }, brief), lines);
  for (const wrong of [
    lines.slice(1),
    lines.map(() => line(1)),
    [...lines.slice(1), line(2)],
    [...lines.slice(1), { ...line(1), text: '[sighs]' }],
    [...lines.slice(1), { ...line(1), text: ' ' }],
  ]) {
    assert.throws(() => parseDialogue({ lines: wrong }, brief));
  }
});
test('cut-ins overlap different speakers and preserve isolation outside their lines', () => {
  const plan = planScene([line(0), line(1, 'interrupt')], [sec, sec], 2);
  assert.equal(plan.cues[1].start, 0.93);
  const takes = [new Float32Array(sec).fill(0.75), new Float32Array(sec).fill(0.5)];
  const one = mixSamples(plan, takes, 0),
    two = mixSamples(plan, takes, 1),
    mix = mixSamples(plan, takes);
  assert.equal(one.length, two.length);
  assert.equal(mix.length, Math.round(plan.duration * sec));
  assert.equal(mix.length % (sec / fps), 0);
  assert.equal(one[sec / 2], 0.75);
  assert.equal(two[sec / 2], 0);
  assert.equal(one[1.5 * sec], 0);
  assert.equal(two[1.5 * sec], 0.5);
  assert.equal(mix[sec], 1);
  assert.equal(mix[mix.length - 1], 0);
});
test('no self-overlap or clipped starts on short exchanges', () => {
  const plan = planScene(
    [line(0), line(1, 'interrupt'), line(0, 'interrupt'), line(0, 'interrupt')],
    [sec, 50, sec, sec],
    2
  );
  assert.ok(plan.cues[2].start >= plan.cues[0].end);
  assert.ok(plan.cues[3].start >= plan.cues[2].end);
  assert.throws(() => planScene([line(0)], [sec], 2), /each speaker/);
  assert.throws(() => planScene([line(0), line(1)], [sec, 0], 2), /audio/);
});
test('director cuts to listener without changing the speaking track', () => {
  const plan = planScene([line(0), line(1, 'pause')], [3 * sec, sec], 2);
  const t = plan.cues[1].start - 0.3;
  assert.equal(frameAt(plan, t, 'Director').focus, 1);
  assert.equal(frameAt(plan, t, 'Speaker').focus, 0);
  assert.equal(frameAt(plan, t, 'Split screen').focus, null);
  assert.equal(frameAt(plan, 0.3, 'Director').focus, null);
});
test('cast layouts fill the frame for two, three and four participants', () => {
  for (const n of [2, 3, 4])
    for (const [w, h] of [
      [720, 1280],
      [1280, 720],
      [960, 960],
    ]) {
      const boxes = Array.from({ length: n }, (_, i) => panel(n, i, w, h));
      assert.equal(
        boxes.reduce((a, b) => a + b.w * b.h, 0),
        w * h
      );
      for (const b of boxes) assert.ok(b.x + b.w <= w && b.y + b.h <= h);
    }
});
