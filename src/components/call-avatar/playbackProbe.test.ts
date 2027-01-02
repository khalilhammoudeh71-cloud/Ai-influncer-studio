import test from 'node:test';
import { recordPerformer } from './performerClip';
import assert from 'node:assert/strict';
import { compareAudio, packetEnergy, summarizePlayback } from './playbackProbe';

function speech(n: number) {
  return Array.from({length:n}, (_,i) => (i % 89 < 15 ? 0 : .1 * (1 + Math.sin(i * .27 + Math.cos(i * .077))) * (i % 31 + 1)/32));
}
const input = speech(1500);
for (const ms of [0, 65, 440, 1500]) {
  test('measures ' + ms + ' ms of real audio delay without a slider value', () => {
    const delayed = input.map((_,i) => .7*(input[i - ms/5] ?? 0));
    assert.equal(compareAudio(input, delayed), ms);
  });
}

test('empty, repetitive, missing, shifting and unrelated waveforms cannot confirm a delay', () => {
  const repeated = input.map((_,i) => Math.sin(i*.1*Math.PI) + 1);
  for (const signal of [[], Array(400).fill(0), input.slice(0,50), repeated]) {
    assert.equal(compareAudio(signal, signal), undefined);
  }
  assert.equal(compareAudio(input, input.map((v, i)=> i < 750 ? v : input[i-30])), undefined);
  assert.equal(compareAudio(input, input.slice().reverse()), undefined);
});

test('time-aligned energy bins survive jitter and ignore gaps rather than filling them with sound', () => {
  for(const rate of [44100,48000]) {
    const bins: number[] = [];
    const wave = new Float32Array(2048).fill(.05);
    for (const end of [0, 1024, 2304, 3200, 4800, 9000]) packetEnergy(bins, wave, rate, end);
    assert.ok(bins[0] > .049 && bins[19] > .049);
    assert.equal(bins[25], undefined);
    assert.ok(bins[34] > .049);
  }
});

test('separates rendered picture delay, studio audio delay and browser queue', () => {
  const result = summarizePlayback(input, input.map((_,i)=>input[i-13] ?? 0), [0,40,80,120,160,200,240,280,320,360,400,440].map(t=>[t,.2]), [51,52,53,54,55], at => at ? at+105 : undefined);
  assert.deepEqual(result, {audioMs:65, videoMs:105, queueMs:53});
  assert.deepEqual(summarizePlayback([], [], [], [], () => undefined), {audioMs:undefined,videoMs:undefined,queueMs:undefined});
});

test('captures only a fixed pair, stops on abort and never stops the performer', async () => {
  const saved = {MediaStream:globalThis.MediaStream, MediaRecorder:globalThis.MediaRecorder};
  let stops = 0, starts = 0;
  const audio = {kind:'audio',readyState:'live'}, video = {kind:'video',readyState:'live'};
  const tracks = [audio,video];
  const source = { getTracks: () => tracks } as unknown as MediaStream;
  try {
    Object.assign(globalThis, {
      MediaStream:class { constructor(public pair:unknown[]) { assert.deepEqual(pair,[audio,video]); } },
      MediaRecorder:class {
        state = 'inactive';
        onstop?: () => void;
        ondataavailable?: (e: {data: Blob}) => void;
        start(){ starts++; this.state='recording'; }
        stop(){ stops++; this.state='inactive'; this.ondataavailable?.({data:new Blob(['avatar'])}); this.onstop?.(); }
      }
    });
    const cancel = new AbortController();
    tracks.push(audio);
    assert.equal(recordPerformer(source, cancel.signal), undefined);
    tracks.pop();
    const capture = recordPerformer(source, cancel.signal)!;
    assert.equal(starts,1);
    cancel.abort();
    assert.equal(await capture.finish(), undefined);
    assert.equal(stops,1);
    const complete = recordPerformer(source, new AbortController().signal)!;
    assert.equal(await (await complete.finish())?.text(),'avatar');
    assert.equal(stops,2);
    assert.equal(recordPerformer(source, cancel.signal), undefined);
  } finally { Object.assign(globalThis, saved); }
});
