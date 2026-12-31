import test from 'node:test';
import assert from 'node:assert/strict';
import { reactionFor, createCallReactions } from './callReactions';
import { setImmediate as tick } from 'node:timers/promises';

test('expression follows the topic, with serious and negated statements ahead of laughter', () => {
  for (const [text, expected] of [
    ['I got the job!', 'excited'], ['That was hilarious 😂', 'amused'], ['This is not funny', 'serious'],
    ['I just lost my dog, lol', 'sad'], ['I did not get the job', 'concerned'],
    ['It was such a shock!', 'surprised'], ['I wonder how that happened', 'curious'],
    ['This is serious', 'serious'], ['I am worried', 'concerned'], ['Thank you for that', 'warm'],
    ['I was teasing you', 'playful'], ['ألف مبروك', 'excited'], ['توفي صديقي', 'sad'],
    ['ههههه', 'amused'], ['مش مضحك', 'serious'], ['أنا زعلان', 'sad'],
    ['Let’s look at tomorrow’s calendar', 'neutral'],
  ]) assert.equal(reactionFor(text), expected, text);
});

test('video only, coalesces reactions, carries emotion into a reply, resets without changing the voice', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const control = createCallReactions();
  const events: string[] = [];
  assert.equal(control.reply('Hilarious'),undefined);
  control.enable(true);
  control.listen('I got the job!');
  const detach = control.attach(async cue => { events.push(cue); });
  await tick();
  assert.equal(control.reply('You did it!'), 'excited');
  control.playback(true);
  t.mock.timers.tick(30000);
  assert.deepEqual(events, ['excited']);
  control.playback(false);
  t.mock.timers.tick(2300);
  await tick();
  assert.deepEqual(events, ['excited', 'neutral']);
  control.listen('My friend passed away');
  assert.equal(control.reply('Oh, I’m here.'), 'comforting');
  await tick();
  assert.equal(events.at(-1),'sad');
  control.listen('What time is it');
  assert.equal(control.reply('It is four.'),'neutral');
  detach();
  control.enable(false);
  assert.equal(control.reply('What a surprise'), undefined);
});

test('no transcript in control messages, only the most recent change is sent after an in-flight update', async () => {
  const control = createCallReactions();
  control.enable(true);
  const events:string[] = [];
  let release!:()=>void;
  const pending = new Promise<void>(resolve => { release=resolve; });
  const stop = control.attach(async cue => { events.push(cue); await pending; });
  control.listen('Very funny');
  control.listen('Congratulations');
  control.listen('I feel sad');
  release();
  await tick();
  assert.deepEqual(events, ['amused','sad']);
  stop();
  control.enable(false);
});

test('unstable partial words do not flash a smile and a partial settles before the final transcript', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const control = createCallReactions();
  control.enable(true);
  const events: string[] = [];
  control.attach(async cue => {events.push(cue);});
  control.preview('Very funny');
  t.mock.timers.tick(100);
  control.preview('Not very funny');
  t.mock.timers.tick(250);
  await tick();
  assert.deepEqual(events,['serious']);
  control.listen('This is not very funny');
  assert.equal(control.reply('Haha, okay'), 'serious');
  control.preview('I got the job');
  control.enable(false);
  t.mock.timers.tick(2300);
  assert.deepEqual(events,['serious']);
});

test('prefetch stays off screen and a control service outage does not stop delivery or leak to a new call', async () => {
  const control = createCallReactions();
  control.enable(true);
  let end:AbortSignal|undefined;
  const events:string[] = [];
  control.attach(async (cue,signal) => {end=signal; events.push(cue); throw Error('remote error');});
  control.listen('I wonder what happened');
  assert.equal(control.reply('That was hilarious!',false),'amused');
  await tick();
  assert.deepEqual(events,['curious']);
  assert.equal(control.reply('That was hilarious!'),'amused');
  await tick();
  assert.deepEqual(events,['curious','amused']);
  control.enable(false);
  assert.equal(end?.aborted,true);
  control.enable(true);
  assert.equal(control.reply('Okay.'),'neutral');
  control.enable(false);
});
