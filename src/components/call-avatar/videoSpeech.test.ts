import assert from 'node:assert/strict';
import test from 'node:test';
import { videoSpeechOpening } from './videoSpeech';
import { createReviewedSpeech } from '../../../shared/reviewedSpeech';

test('only an approved opening starts early and the rest plays exactly once', t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const spoken: string[] = [];
  const opening = videoSpeechOpening(new AbortController().signal, s=>spoken.push(s));
  const stream = createReviewedSpeech(s=>opening.offer(s,true),s=>!s.includes('Skip'));
  stream.push('Skip this.');
  stream.push('Tell me more');
  t.mock.timers.tick(500);
  assert.deepEqual(spoken,[]);
  stream.push('كيف صار هيك؟');
  t.mock.timers.tick(119);
  assert.deepEqual(spoken,[]);
  t.mock.timers.tick(1);
  assert.deepEqual(spoken,['كيف صار هيك؟']);
  stream.push('أنا معك.');
  t.mock.timers.tick(500);
  assert.equal(opening.finish(stream.text),'أنا معك.');
  assert.equal(spoken.length,1);
});

test('fast or unreviewed replies keep a single synthesis, interrupts discard the delayed start', t => {
  t.mock.timers.enable({apis:['setTimeout']});
  for (const kind of ['fast','unreviewed','incomplete','interrupted']) {
    const controller = new AbortController();
    const opening = videoSpeechOpening(controller.signal,()=>assert.fail('unexpected opening for '+kind));
    opening.offer(kind==='incomplete'?'Hello':'Hello.',kind==='unreviewed'?undefined:true);
    opening.offer('There.',true);
    if (kind === 'interrupted') controller.abort();
    if (kind !== 'fast') t.mock.timers.tick(500);
    assert.equal(opening.finish('Hello. There.'),kind==='interrupted'?'':'Hello. There.');
    t.mock.timers.tick(500);
  }
});

test('a slow closing event never repeats the opening or silently replaces it', t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const opening = videoSpeechOpening(new AbortController().signal,()=>{});
  opening.offer('Hello, there.',true);
  t.mock.timers.tick(500);
  assert.equal(opening.finish(' Hello,  there. '),'');
  assert.throws(()=>opening.finish('Something else.'),/changed/);
});
