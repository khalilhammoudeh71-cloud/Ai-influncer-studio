import assert from 'node:assert/strict';
import test from 'node:test';
import { createSpokenDialogueStream } from './voiceRouting';
import { createVideoReplyCue } from './videoReplyCue';

test('video metadata survives split model tokens, stays out of speech, and only accompanies the first reviewed sentence', () => {
  const cue = createVideoReplyCue(true);
  const delivered: unknown[] = [];
  const talk = createSpokenDialogueStream(text => delivered.push([text.trim(), cue.take()]), undefined, cue.attempt());
  for (const ch of '[face=sad]\nصعبة كتير. أنا معك.') talk.push(ch);
  assert.equal(talk.flush(), 'صعبة كتير. أنا معك.');
  assert.deepEqual(delivered,[['صعبة كتير.', 'sad'],['أنا معك.',undefined]]);
});

test('no reaction escapes a rejected candidate, forged data, ordinary audio call or hidden reasoning', () => {
  for (const [video, input] of [
    [true,'[face=not-real] Hi.'],[true,'This is an example. [face=warm] Hi.'],
    [true,'<think>[face=excited]</think> Hi.'],[false,'[face=excited] Hi.'],
    [true,'Hi.'],[true,'[face=concerned'],
  ] as const) {
    const cue = createVideoReplyCue(video);
    const rejected = createSpokenDialogueStream(()=>{},undefined,cue.attempt());
    rejected.push('[face=amused] Discarded.');
    rejected.flush();
    const next = createSpokenDialogueStream(()=>{},undefined,cue.attempt());
    next.push(input);
    assert.doesNotMatch(next.flush(), /face=/);
    assert.equal(cue.take(),undefined,input);
    if (!video) assert.equal(cue.instructions,'');
  }
});
