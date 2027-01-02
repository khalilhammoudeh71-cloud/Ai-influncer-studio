import assert from 'node:assert/strict';
import test from 'node:test';
import { delayReport, observeAudio } from './previewAudio';

function testSignal(getOutputTimestamp?: () => AudioTimestamp) {
  const graph = { getOutputTimestamp, sampleRate: 48000, currentTime: 0, createAnalyser: () => ({}) };
  function tap() {
    let analyser: AnalyserNode | undefined;
    let firstSample = Infinity;
    return {
      context: graph,
      connect(next: AnalyserNode) {
        analyser = next;
        next.getFloatTimeDomainData = (data) => {
          data.fill(0);
          const first = firstSample - Math.round(graph.currentTime * graph.sampleRate) + data.length;
          if (first >= 0 && first < data.length) data[first] = 0.25;
        };
      },
      disconnect(node: AnalyserNode) { assert.equal(node, analyser); analyser = undefined; },
      sound(ms: number) { firstSample = ms * 48; },
    };
  }
  const input = tap(), output = tap();
  const meter = observeAudio(input as unknown as AudioNode, output as unknown as AudioNode);
  function sample(ms: number) {
    graph.currentTime = ms / 1000;
    return meter.sample();
  }
  return { input, output, meter, sample };
}

for (const ms of [1, 2, 3, 4, 5, 10, 15, 20, 60, 141, 142, 143, 440]) {
  test('measure a ' + ms + ' ms shift from samples on both sides of the speaker delay', () => {
    const { input, output, meter, sample } = testSignal();
    input.sound(101);
    output.sound(101 + ms);
    sample(101.5); // Between the input and even the shortest 1 ms delay.
    assert.equal(meter.measured(), undefined);
    sample(110 + ms);
    assert.equal(meter.measured(), ms);
    meter.close();
  });
}

test('an incoming signal without output cannot pass as playback', () => {
  const { input, sample, meter } = testSignal();
  input.sound(30);
  assert.equal(sample(40), undefined);
  assert.equal(sample(550), undefined);
  assert.equal(meter.measured(), undefined);
  meter.close();
});

test('report the observed shift even when it differs from the selected value', () => {
  assert.match(delayReport(60, 440), /60 ms measured, 440 ms set/);
  assert.match(delayReport(0, 5), /0 ms measured, 5 ms set/);
  assert.doesNotMatch(delayReport(undefined, 440), /440 ms/);
  assert.match(delayReport(0, 0), /0 ms measured/);
});

test('report the first sound on the device presentation clock used for video timing', () => {
  const { input, output, sample, meter } = testSignal(() => ({ contextTime: .2, performanceTime: 1234 }));
  input.sound(100);
  output.sound(220);
  sample(110);
  assert.equal(sample(230), 1254);
  assert.equal(meter.measured(), 120);
});
