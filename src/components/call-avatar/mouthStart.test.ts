import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MouthStart } from './mouthStart';
import { maxDelay, speechLeadIn } from './voiceDelay';

function setup() {
  let delay = 0;
  const gate = new MouthStart(ms => { delay = ms; });
  gate.frame(20, .12);
  gate.frame(70, .11);
  gate.frame(120, .13);
  return { gate, delay: () => delay };
}

test('a mouth already moving when the first sound is sampled releases promptly', () => {
  const {gate,delay}=setup();
  gate.arm(130);
  gate.frame(420,.24);
  gate.frame(460,.25);
  gate.sample(485,.05,530);
  assert.equal(gate.waiting,false);
  assert.equal(delay(),speechLeadIn);
});

test('an earlier smile, or a smile that has faded, cannot open the next word', () => {
  for(const faded of [true,false]) {
    const {gate,delay}=setup();
    gate.arm(130);
    gate.frame(160,.24);
    gate.frame(200,.25);
    if(faded) gate.frame(230,.12);
    gate.sample(faded?245:385,.05);
    assert.equal(gate.waiting,true);
    assert.equal(delay(),maxDelay);
  }
});

test('buffer speech until visible motion even when sound arrives 700 ms before the lips', () => {
  const { gate, delay } = setup();
  gate.arm(120);
  assert.equal(delay(), maxDelay);
  gate.sample(200, .1);
  gate.frame(400, .3);
  gate.frame(440, .12);
  for (const t of [500, 600, 700, 800]) gate.frame(t, .12);
  gate.sample(870, .1);
  assert.equal(delay(), maxDelay);
  gate.frame(900, .21);
  gate.frame(950, .24);
  gate.sample(960, .1);
  assert.ok(delay() >= 760 && delay() < 880);
  gate.arm(970);
  assert.notEqual(delay(), maxDelay);
});

test('a throttled timer preserves the first buffered word and manual adjustment cancels the hold', () => {
  const { gate, delay } = setup();
  gate.arm(120);
  gate.sample(200, .01);
  gate.sample(1400, .1);
  assert.ok(delay() >= 1200 && delay() < maxDelay);
  gate.arm(3200);
  gate.cancel();
  gate.sample(3500, .1);
  gate.sample(4800, .1);
  assert.equal(gate.waiting, false);
});

test('do not arm on missing video, or replay the previous reply in a short gap', () => {
  const gate = new MouthStart(() => assert.fail('Unexpected hold'));
  gate.arm(100);
  gate.sample(120, .1);
  gate.frame(140, .1);
  gate.frame(190, .1);
  gate.frame(240, .1);
  gate.arm(270);
});

test('measure the first visible change against device playout and wait for confirmation', () => {
  let target: number | undefined;
  const gate = new MouthStart(() => {}, delay => { target = delay; });
  for (const time of [40, 80, 120]) gate.frame(time, .1);
  gate.arm(150);
  gate.sample(200, .1, 375);
  gate.frame(1020, .23);
  gate.sample(1030, .1, 1205);
  assert.equal(target, undefined);
  gate.frame(1060, .24);
  gate.sample(1070, .1, 1245);
  assert.equal(target, 1020 - 375 + speechLeadIn);
});

test('a stale frame or a device timestamp ahead of the first opening cannot discard the voice hold', () => {
  for (const visible of [true, false]) {
    let current = speechLeadIn;
    let settled: number | undefined;
    const gate = new MouthStart(ms => { current = ms; }, ms => { settled = ms; });
    for (const t of [20, 60, 100]) gate.frame(t, .1);
    gate.arm(130);
    gate.sample(180, .1, 365);
    if (visible) {
      gate.frame(225, .18);
      gate.frame(265, .23);
    }
    gate.sample(330, .1, 515);
    assert.equal(gate.waiting, false);
    assert.ok(current >= speechLeadIn);
    assert.equal(settled, speechLeadIn);
  }
});

test('a quick opening still uses the entire requested head start, once', () => {
  let first = 0, settled = 0;
  const gate = new MouthStart(ms => { first = ms; }, ms => { settled = ms; });
  for (const t of [20, 60, 100]) gate.frame(t, .1);
  gate.arm(110);
  gate.sample(200, .1, 185);
  gate.frame(300, .2);
  gate.frame(335, .19);
  gate.sample(340, .09);
  assert.equal(settled, 115 + speechLeadIn);
  assert.ok(first >= settled);
});

test('a missing opening frame cannot make the entire phrase more than a second late', () => {
  const {gate, delay} = setup();
  gate.arm(140);
  gate.sample(200, .1);
  for (let time = 220; time <= 1500; time += 20) gate.sample(time, .1);
  assert.ok(delay() <= 300);
  assert.equal(gate.waiting, false);
});
