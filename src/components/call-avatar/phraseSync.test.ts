import test from 'node:test';
import assert from 'node:assert/strict';
import { PhraseSync } from './phraseSync';

// Uneven syllables, 25 fps video and one audio measurement every 20 ms.
function line(sync: PhraseSync, start: number, lead: number, silent = false, still = false) {
  const pulses = [120, 415, 600, 940, 1320, 1520, 1870, 2200, 2450];
  const energy = (at: number) => pulses.reduce((v,t) => v + Math.exp(-(((at-t) / 64)**2)), 0);
  const changes: number[] = [];
  for (let i = 0; i <= 2700; i += 20) {
    if (!(i % 40)) sync.opening(start+i, still ? .20 : energy(i+lead)*.22);
    const next = sync.level(start+i, silent ? 0 : energy(i)*.08);
    if (next !== undefined) changes.push(next);
  }
  return changes;
}

test('tracks early lips as the lead changes between phrases without using future speech', () => {
  const sync = new PhraseSync();
  const a = line(sync,0,180);
  const b = line(sync,3200,95);
  assert.ok(a.length && Math.abs(a.at(-1)! - 180) <= 15, String(a));
  assert.ok(b.length && Math.abs(b.at(-1)! - 95) <= 15, String(b));
});

test('listening gestures, frozen video, missing frames and stale samples cannot set a new delay', () => {
  const sync = new PhraseSync();
  assert.deepEqual(line(sync,0,150,true), []);
  assert.deepEqual(line(sync,3000,120,false,true), []);
  line(sync,6000,180);
  sync.reset();
  for (let i = 8500; i < 10000; i+=20)
    assert.equal(sync.level(i,.02),undefined);
});

test('a single bad timestamp cannot disable corrections for the rest of a call', () => {
  const sync = new PhraseSync();
  sync.level(Infinity, .10);
  sync.opening(Infinity, .15);
  assert.ok(line(sync, 100, 170).length);
});
