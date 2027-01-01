import test from 'node:test';
import assert from 'node:assert/strict';
import { returnedSpeech } from './returnedSpeech';

test('the return monitor only reads performer audio, includes output delay, and cancels interrupted onsets', t => {
  t.mock.timers.enable({apis:['setInterval','setTimeout']});
  const stream = {} as MediaStream;
  let level = 0, heard = 0, disconnects = 0, samples = 0;
  const analyser = {
    getFloatTimeDomainData(data: Float32Array) { samples++; data.fill(level); },
  };
  const ctx = {
    state: 'running', sampleRate: 48000, createAnalyser: () => analyser,
    createMediaStreamSource(input: MediaStream) {
      assert.equal(input, stream);
      return { connect(node: AudioNode) { assert.equal(node, analyser); }, disconnect() { disconnects++; } };
    },
  } as unknown as AudioContext;
  const monitor = returnedSpeech(ctx, stream, () => 65);
  const detections:boolean[]=[];
  const start = () => monitor.arm(detected => { heard++; detections.push(detected); });
  start();
  level = 0.0001;
  t.mock.timers.tick(640);
  assert.equal(heard, 0);
  level = 0.05;
  t.mock.timers.tick(30);
  assert.equal(heard, 0);
  t.mock.timers.tick(80);
  assert.equal(heard, 1);
  const count = samples;
  t.mock.timers.tick(3000);
  assert.equal(samples, count, 'monitor sleeps between replies');
  start();
  t.mock.timers.tick(30);
  monitor.cancel();
  t.mock.timers.tick(5000);
  assert.equal(heard, 1);
  level = 0;
  start();
  t.mock.timers.tick(2600);
  assert.equal(heard, 2, 'very quiet speech has a bounded fallback');
  assert.deepEqual(detections,[true,false],'the fallback cannot count as a measured reply');
  start();
  monitor.close();
  t.mock.timers.tick(5000);
  assert.equal(heard, 2);
  assert.equal(disconnects, 1);
});

test('a browser that cannot analyse remote speech still starts the normal reaction', () => {
  let heard = 0;
  const monitor = returnedSpeech({state:'running'} as AudioContext, {} as MediaStream, () => 0);
  monitor.arm(() => { heard++; });
  monitor.close();
  assert.equal(heard, 1);
});
