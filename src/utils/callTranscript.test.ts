import test from 'node:test';
import assert from 'node:assert/strict';
import { CallTranscript } from './callTranscript';

test('provisional speech stays out of committed history and duplicate finals commit once', () => {
  const committed: any[] = [], previews: any[] = [];
  const transcript = new CallTranscript(m => committed.push(m), m => previews.push(m), 'call');
  transcript.receive('reply', 'model', 'We can', false);
  transcript.receive('reply', 'model', 'We could', false);
  assert.equal(committed.length, 0);
  assert.equal(previews.at(-1).content, 'We could');
  transcript.receive('reply', 'model', 'We could try tomorrow.');
  transcript.receive('reply', 'model', 'We could try tomorrow.');
  assert.equal(committed.length, 1);
  assert.equal(committed[0].content, 'We could try tomorrow.');
});

test('interruptions preserve one turn and delayed finals cannot erase delivery uncertainty', () => {
  const committed: any[] = [];
  const transcript = new CallTranscript(m => committed.push(m), undefined, 'call');
  transcript.receive('reply', 'model', 'We can visit the museum', false);
  transcript.interrupt();
  transcript.receive('reply', 'model', 'We can visit the museum tomorrow.');
  assert.equal(new Set(committed.map(m => m.id)).size, 1);
  assert.match(committed.at(-1).content, /interrupted/);
  transcript.correct('reply', 'We can visit');
  assert.doesNotMatch(committed.at(-1).content, /museum|tomorrow/);
  assert.match(committed.at(-1).content, /interrupted/);
});

test('finishing playback protects earlier turns, and provider IDs cannot collide across calls or roles', () => {
  const committed: any[] = [];
  const transcript = new CallTranscript(m => committed.push(m), undefined, 'a');
  transcript.receive('same', 'model', 'Done.');
  transcript.finish();
  transcript.receive('same', 'user', 'Thanks.');
  transcript.interrupt();
  const other = new CallTranscript(m => committed.push(m), undefined, 'b');
  other.receive('same', 'model', 'Done.');
  assert.equal(committed.length, 3);
  assert.equal(new Set(committed.map(m => m.id)).size, 3);
  assert.ok(committed.every(m => !m.content.includes('interrupted')));
});

test('late text and corrections cannot outrun the measured video playback',()=>{
  const rows=new Map<string,string>();
  const transcript=new CallTranscript(m=>rows.set(m.id,m.content),undefined,'a');
  transcript.receive('1','model','Where did you last see him? Is the gate open?');
  transcript.interrupt(undefined,1100);
  transcript.correct('1','Where did you last see him?');
  transcript.receive('1','model','Where did you last see him? Is the gate open?');
  assert.match(rows.get('a-model-1')!,/^Where did…\n.*approximate/);
  transcript.correct('1','Where?');
  assert.match(rows.get('a-model-1')!,/^Where\?\n.*interrupted/);
  transcript.receive('1','model','Where did you last see him? Is the gate open?');
  assert.doesNotMatch(rows.get('a-model-1')!,/last|gate|did/);
  assert.equal(rows.size,1);
});

test('preserve the heard excerpt across late finals and handle a cut before the first word',()=>{
  const rows=new Map<string,string>();
  const transcript=new CallTranscript(m=>rows.set(m.id,m.content),undefined,'a');
  transcript.interrupt({key:'1',content:'Oh wow…'},2050);
  transcript.correct('1','Oh wow I saw it too.');
  assert.match(rows.get('a-model-1')!,/^Oh wow…\n.*approximate/);
  transcript.receive('2','model','This was queued.');
  transcript.interrupt(undefined,150);
  transcript.correct('2','This was');
  assert.doesNotMatch(rows.get('a-model-2')!,/This|queued/);
  assert.match(rows.get('a-model-2')!,/interrupted/);
});
