import test from 'node:test';
import assert from 'node:assert/strict';
import { reactionFor, createCallReactions } from './callReactions';
import { setImmediate as tick } from 'node:timers/promises';

test('only measured first audio after a final caller turn contributes to reply time',t=>{
  let now=100;
  const r=createCallReactions(()=>now);
  r.enable(true);
  t.after(()=>r.enable(false));
  r.listen('One');
  const late=r.whenHeard();
  r.interrupt();
  r.listen('Two');
  now+=1250;
  late(true);
  assert.equal(r.replyMs(),undefined);
  const sound=r.whenHeard();
  now+=830;
  sound(true);
  assert.equal(r.replyMs(),2080);
  now+=2300;
  r.whenHeard()(true);
  assert.equal(r.replyMs(),2080);
  r.listen('Three');
  r.whenHeard()(false);
  assert.equal(r.replyMs(),undefined);
  r.listen('Four');
  now+=1650;
  r.whenHeard()(true);
  r.enable(false);
  assert.equal(r.replyMs(),undefined);
});

test('ordinary answers prepare posture before returned sound, settle and yield to bad news', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const r = createCallReactions(), poses: string[] = [];
  r.enable(true);
  t.after(() => r.enable(false));
  r.attach(async (cue,_,pose) => { poses.push(cue + pose); });
  r.listen('What time is it');
  r.interpret('neutral');
  const heard = r.whenHeard();
  await tick();
  assert.deepEqual(poses,['conversational0']);
  heard();
  r.playback(true);
  r.reply('It is four.');
  await tick();
  assert.deepEqual(poses,['conversational0']);
  r.playback(false);
  t.mock.timers.tick(1700);
  await tick();
  assert.equal(poses.at(-1),'neutral0');
  r.attend();
  await tick();
  r.listen('What day is it');
  r.whenHeard()();
  await tick();
  assert.equal(poses.at(-1),'conversational1');
  r.interrupt();
  r.listen('She is missing!');
  r.whenHeard()();
  await tick();
  assert.equal(poses.at(-1),'alarmed0');
  assert.equal(poses.length,5);
});

test('typed input gets a listening pose and a short answer gets one early speaking pose',async t=>{
  const r=createCallReactions(),sent:string[]=[];
  r.enable(true);
  t.after(()=>r.enable(false));
  r.attach(async(cue,_,pose)=>{sent.push(cue+pose);});
  r.listen('What time is the train?',true);
  await tick();
  assert.deepEqual(sent,['attentive0']);
  r.preview('Four',false);
  await tick();
  assert.deepEqual(sent,['attentive0','conversational0']);
  r.preview('Four thirty.',false);
  r.reply('Four thirty.');
  r.whenHeard()(true);
  await tick();
  assert.equal(sent.length,2);
  r.interrupt();
  r.listen('She is missing!',true);
  r.preview('Tell me',false);
  r.whenHeard()(true);
  await tick();
  assert.deepEqual(sent,['attentive0','conversational0','alarmed0']);
});

test('one shift at a phrase break keeps the emotion and cannot carry into another turn',async t=>{
  const r=createCallReactions(),sent:string[]=[];
  r.enable(true);
  t.after(()=>r.enable(false));
  r.attach(async(cue,_,pose)=>{sent.push(cue+pose);});
  r.listen('I am worried');
  r.whenHeard()(true);
  await tick();
  r.phraseBreak();
  await tick();
  r.phraseBreak();
  await tick();
  assert.deepEqual(sent,['concerned0','concerned1']);
  r.playback(false);
  r.listen('I am still worried');
  await tick();
  assert.equal(sent.at(-1),'concerned2');
  r.interrupt();
  r.listen('We both cracked up!');
  r.whenHeard()(true);
  r.phraseBreak();
  await tick();
  assert.deepEqual(sent.slice(3),['amused0']);
});

test('a slow posture change cannot resurrect a smile after a typed interruption',async t=>{
  const r=createCallReactions(),sent:string[]=[];
  r.enable(true);
  t.after(()=>r.enable(false));
  let release!:()=>void;
  const pending=new Promise<void>(resolve=>{release=resolve});
  r.attach(async cue=>{sent.push(cue); if(cue==='attentive')await pending;});
  r.listen('What do you think?',true);
  r.preview('Well',false);
  r.interpret('playful');
  const old=r.whenHeard();
  r.interrupt();
  r.listen('My dog is missing',true);
  release();
  await tick();
  old(true);
  r.phraseBreak();
  await tick();
  assert.deepEqual(sent,['attentive','alarmed']);
  assert.equal(r.replyMs(),undefined);
});

test('movement varies across real turns, never across packets, retries or sessions', async t => {
  const call = createCallReactions();
  call.enable(true);
  t.after(() => call.enable(false));
  const poses: string[] = [];
  let rejectFirst = true;
  const send = async (cue: string, _signal: AbortSignal, pose: number) => {
    if (cue === 'neutral') return;
    poses.push(cue + pose);
    if (rejectFirst) { rejectFirst = false; throw Error('offline'); }
  };
  call.attach(send);
  for (let turn = 0; turn < 4; turn++) {
    call.attend();
    call.attend();
    await tick();
    call.listen('I am worried');
    await tick();
    call.interpret('concerned');
    call.reply('Tell me more');
    call.playback(true);
    await tick();
    call.interrupt();
    await tick();
  }
  call.attach(send);
  call.attend();
  await tick();
  assert.deepEqual(poses, [
    'attentive0','concerned0','attentive0','concerned1','attentive1','concerned2',
    'attentive2','concerned0','attentive0',
  ]);
});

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
  assert.deepEqual(events, ['excited', 'warm', 'neutral']);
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

test('ordinary caller speech gets one attentive response without VAD and yields to real news', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const r = createCallReactions(), sent: string[] = [];
  r.enable(true);
  t.after(() => r.enable(false));
  r.attach(async cue => { sent.push(cue); });
  r.preview('I was on my way', false);
  r.preview('...');
  t.mock.timers.tick(400);
  assert.deepEqual(sent,[]);
  r.preview('I was');
  t.mock.timers.tick(80);
  r.preview('I was on my way');
  t.mock.timers.tick(180);
  await tick();
  assert.deepEqual(sent,['attentive']);
  r.preview('I was on my way home');
  r.attend();
  r.preview('I was on my way home and I got robbed');
  t.mock.timers.tick(95);
  await tick();
  assert.deepEqual(sent,['attentive','alarmed']);
  r.preview('I was on my way');
  t.mock.timers.tick(300);
  await tick();
  assert.deepEqual(sent,['attentive','alarmed']);
});

test('new speech releases the previous smile but neutral partials never erase a reaction in progress', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const r = createCallReactions(), sent: string[] = [];
  r.enable(true);
  t.after(() => r.enable(false));
  r.attach(async cue => { sent.push(cue); });
  r.listen('Just kidding');
  r.playback(true);
  await tick();
  t.mock.timers.tick(1500);
  r.playback(false);
  await tick();
  r.preview('I was walking');
  t.mock.timers.tick(200);
  await tick();
  assert.deepEqual(sent,['playful','warm','attentive']);
  r.preview('I got the job');
  t.mock.timers.tick(250);
  await tick();
  r.preview('just yesterday');
  t.mock.timers.tick(250);
  await tick();
  assert.equal(sent.at(-1),'excited');
});

test('the neutral attention fallback never survives a final, interruption, or closed call', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const r = createCallReactions(), sent: string[] = [];
  r.enable(true);
  r.attach(async cue => { sent.push(cue); });
  r.preview('I was walking');
  r.listen('I was walking');
  t.mock.timers.tick(500);
  r.preview('I was walking');
  r.interrupt();
  t.mock.timers.tick(500);
  r.preview('I was walking');
  r.enable(false);
  t.mock.timers.tick(500);
  await tick();
  assert.deepEqual(sent,[]);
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

test('a present threat takes priority over earlier laughter in Arabic and English', () => {
  for (const phrase of [
    'الشرطة بدوروا علي هلأ أوكي', 'الشّرطة عم يدوّروا عليّ هلّق', 'الشرطه بتدور عليا',
    'ههههه بس البوليس عم يفتش علي', 'الشرطة بتلاحقني', 'في حدا عم يلحقني',
    'The police are looking for me right now', 'LOL the cops are after me', 'Someone is following me',
  ]) assert.equal(reactionFor(phrase), 'alarmed', phrase);
  for (const phrase of ['الشرطة بتنظّم السير', 'الشرطة ما عم يدوروا علي', 'The police are not looking for me', 'the police are looking for my phone']) {
    assert.equal(reactionFor(phrase),'neutral',phrase);
  }
  for (const phrase of ['عندي خبر مش منيح', 'صار معي حادث', 'خبر مو حلو', 'مش فرحان', 'أنا بالمستشفى']) {
    assert.equal(reactionFor(phrase),'concerned',phrase);
  }
});

test('alarm interrupts a smile while listening and a light reply cannot override the concern', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const call = createCallReactions();
  const sent: string[] = [];
  call.enable(true);
  call.attach(async cue => { sent.push(cue); });
  call.listen('ضحكتني');
  await tick();
  call.preview('الشرطة بدوروا علي هلأ');
  t.mock.timers.tick(250);
  await tick();
  call.listen('الشرطة بدوروا علي هلأ أوكي');
  assert.equal(call.reply('شو صار؟'), 'comforting');
  assert.equal(call.reply('يا سلام'), 'comforting');
  call.playback(true);
  t.mock.timers.tick(14000);
  await tick();
  assert.deepEqual(sent,['amused','alarmed']);
  call.playback(false);
  t.mock.timers.tick(2000);
  await tick();
  call.listen('خبر حلو، نجحت');
  await tick();
  assert.deepEqual(sent,['amused','alarmed','concerned','excited']);
  call.enable(false);
});

test('context from the reply model covers implicit loss and overrides a stray laugh or congratulations', async () => {
  const call = createCallReactions();
  call.enable(true);
  const events:string[] = [];
  call.attach(async cue => { events.push(cue); });
  call.listen('اليوم أول عيد في كرسي فاضي عالسفرة');
  call.interpret('sad');
  assert.equal(call.reply('شو صار؟'),'comforting');
  assert.equal(call.reply('Thank you for telling me.'),'comforting');
  await tick();
  assert.equal(events.at(-1),'sad');
  call.listen('What a great day, they just gave my desk to someone else, lol');
  call.interpret('concerned');
  assert.equal(call.reply('That must have been hard.'),'comforting');
  await tick();
  assert.equal(events.at(-1),'concerned');
  call.listen('الشرطة بدوروا علي');
  call.interpret('excited');
  assert.equal(call.reply('Great news!'),'comforting');
  call.listen('I got the job');
  call.interpret('unknown');
  assert.equal(call.reply('Well done!'),'excited');
  call.enable(false);
});

test('the outcome matters more than a hospital or a scare, in both languages', async () => {
  const call = createCallReactions();
  const events: string[] = [];
  call.enable(true);
  call.attach(async cue => {events.push(cue)});
  for (const text of [
    'Dad is out of the hospital. He made a full recovery!',
    'I was scared but he is fine now!',
    'بابا طلع من المستشفى وصار منيح، كتير مبسوط',
    'كان عندي خوف بس الحمد لله طلع بخير',
    'He was in hospital بس هلّق صار بخير',
  ]) {
    assert.equal(reactionFor(text),'relieved',text);
    call.listen(text);
    call.interpret('relieved');
    assert.equal(call.reply('What a relief!'),'warm');
    await tick();
    assert.equal(events.at(-1),'relieved');
  }
  call.listen('The hospital just hired my daughter!');
  call.interpret('excited');
  assert.equal(call.reply('She did it!'),'excited');
  call.listen('My dad did not make a full recovery. I am worried.');
  call.interpret('warm');
  assert.equal(call.reply('Take your time.'),'comforting');
  for(const text of ['He is out of hospital, but still very sick', 'She is not safe now.', 'طلع من المستشفى بس بعده تعبان', 'He was fine, but now he is back in hospital.']) {
    assert.equal(reactionFor(text),'concerned',text);
  }
  call.enable(false);
});

test('acknowledges current danger over a prior resolution and respects subtle social cues', () => {
  assert.equal(reactionFor("I thought I was safe. Someone is following me now."),'alarmed');
  assert.equal(reactionFor("I was out of danger but now I'm in danger"),'alarmed');
  assert.equal(reactionFor("That sounds too good to be true"),'skeptical');
  assert.equal(reactionFor("You're making me blush"),'shy');
  const call = createCallReactions();
  call.enable(true);
  call.listen('My friend passed away, haha');
  call.interpret('amused');
  assert.equal(call.reply('Oh.'),'comforting');
  call.enable(false);
});

test('a short laugh softens without looping, surprise yields to attention, and serious news cancels pending motion', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const call = createCallReactions();
  const events:string[]=[];
  call.enable(true);
  call.attach(async cue=>{events.push(cue)});
  call.listen('That was hilarious!');
  call.playback(true);
  await tick();
  t.mock.timers.tick(1600);
  await tick();
  assert.deepEqual(events,['amused','warm']);
  call.reply('Another sentence.');
  await tick();
  assert.equal(events.at(-1),'warm');
  call.playback(false);
  call.listen('Guess what!');
  t.mock.timers.tick(1300);
  await tick();
  assert.equal(events.at(-1),'curious');
  call.listen('Guess what!');
  call.listen('My father passed away');
  t.mock.timers.tick(3500);
  await tick();
  assert.equal(events.at(-1),'sad');
  call.enable(false);
});

test('brief follow-ups remember the mood after the face relaxes, expire and never cross calls', async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const call=createCallReactions();
  call.enable(true);
  call.listen('I lost my job');
  call.playback(true);
  call.playback(false);
  t.mock.timers.tick(3500);
  call.listen('Yeah, exactly.');
  assert.equal(call.reply('I understand.'),'comforting');
  call.listen('What time is it?');
  assert.equal(call.reply('Four.'),'neutral');
  call.listen('I got the job!');
  call.listen('إيه بالزبط');
  assert.equal(call.reply('طيب'),'warm');
  t.mock.timers.tick(31000);
  call.listen('Exactly.');
  assert.equal(call.reply('Right.'),'neutral');
  call.listen('My dad died');
  call.enable(false); call.enable(true);
  call.listen('Exactly.');
  assert.equal(call.reply('Right.'),'neutral');
  call.enable(false);
});

test('a new turn cancels the previous post-playback smile even when it arrives inside 650 ms', async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const call=createCallReactions();
  const events:string[]=[];
  call.enable(true);
  call.attach(async cue=>{events.push(cue)});
  call.listen('I got the job!');
  call.playback(true);
  call.playback(false);
  call.listen('My friend died');
  t.mock.timers.tick(1000);
  await tick();
  assert.deepEqual(events,['excited','sad']);
  call.enable(false);
});

test('a chuckle cannot repeat on queued speech or every short exchange',()=>{
  const call = createCallReactions();
  assert.equal(call.voiceBeat('amused',true),undefined);
  call.enable(true);
  assert.equal(call.voiceBeat('amused',true),'opening');
  assert.equal(call.voiceBeat('amused',false),'continuation');
  assert.equal(call.voiceBeat('amused',true),'continuation');
  assert.equal(call.voiceBeat('comforting',true),'opening');
  call.enable(false);
});

test('an interim laugh still fades after the final transcript and an interruption cancels pending cues',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const call=createCallReactions();
  const events:string[]=[];
  call.enable(true);
  call.attach(async cue=>{events.push(cue)});
  call.preview('That was hilarious!');
  t.mock.timers.tick(240);
  await tick();
  assert.equal(events.at(-1),'amused');
  call.listen('That was hilarious!');
  call.interpret('amused');
  call.playback(true);
  t.mock.timers.tick(1500);
  await tick();
  assert.equal(events.at(-1),'warm');
  call.preview('I got the job!');
  call.interrupt();
  await tick();
  call.listen('My friend died');
  t.mock.timers.tick(3500);
  await tick();
  assert.deepEqual(events,['amused','warm','neutral','sad']);
  call.enable(false);
});

test('sudden danger interrupts a joke, stays through a warm reply and releases only on safe news',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const reactions=createCallReactions(), sent:string[]=[];
  reactions.enable(true);
  const detach=reactions.attach(async cue=>{sent.push(cue)});
  reactions.listen('My dog sang karaoke. It was hilarious!');
  await tick();
  assert.equal(sent.at(-1),'amused');
  reactions.listen('He ran out into traffic. He’s missing! Everyone is terrified.');
  reactions.interpret('warm');
  assert.equal(reactions.reply('Oh no! Tell me more.'),'comforting');
  await tick();
  assert.ok(['alarmed','concerned'].includes(sent.at(-1)!));
  reactions.listen('He’s back home safe and sound.');
  await tick();
  assert.equal(sent.at(-1),'relieved');
  detach();
});
test('separate danger from ordinary missed events and uncertain outcomes',()=>{
  for(const s of ['She’s missing','Our dog ran into traffic','I can’t find my daughter','My friend went missing']) assert.equal(reactionFor(s),'alarmed',s);
  for(const s of ['I am missing a deadline','He is missing his keys','She is missing you', 'He is missing school']) assert.notEqual(reactionFor(s),'alarmed',s);
  for(const s of ['I hope she is home safe','I wish he was safe at home','She is not safe at home','He was home safe, but now he is missing']) assert.notEqual(reactionFor(s),'relieved',s);
  assert.equal(reactionFor('The puppy ran into traffic, but now she is home safe.'),'relieved');
});

test('an interruption with new context goes directly from laughter to alarm',async()=>{
  const calls:string[]=[];
  const r=createCallReactions();
  r.enable(true);
  const stop=r.attach(async cue=>{calls.push(cue)});
  r.listen('Hilarious!');
  await tick();
  r.interrupt();
  r.listen("He's missing!");
  await tick();
  assert.deepEqual(calls,['amused','alarmed']);
  r.interrupt();
  await tick();
  assert.equal(calls.at(-1),'neutral');
  stop();
});

test('alarm settles into quiet concern until the caller resolves the scare or the pause ends',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  for(const resolved of [true,false]){
    const r=createCallReactions(),events:string[]=[];
    r.enable(true);
    const detach=r.attach(async cue=>{events.push(cue)});
    r.listen("She’s missing and everyone is terrified.");
    r.playback(true);
    await tick();
    r.playback(false);
    t.mock.timers.tick(3200);
    await tick();
    assert.deepEqual(events,['alarmed','concerned']);
    if(resolved)r.listen('She’s back home safe and sound.');
    else t.mock.timers.tick(2000);
    await tick();
    assert.equal(events.at(-1),resolved?'relieved':'neutral');
    detach();
  }
});

test('laughter and relief survive synthesis latency then fade once from the first audio packet',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  for(const line of ['The whole room burst out laughing!', 'She is home safe.']){
    const r=createCallReactions(), sent:string[]=[];
    r.enable(true);
    r.attach(async cue=>{sent.push(cue)});
    r.listen(line);
    const peak=line.includes('laughing')?'amused':'relieved';
    await tick();
    t.mock.timers.tick(2100);
    r.interpret(peak);
    r.reply('Oh, wow.');
    r.playback(true);
    t.mock.timers.tick(800);
    r.playback(true);
    await tick();
    assert.deepEqual(sent,[peak]);
    t.mock.timers.tick(720);
    await tick();
    assert.deepEqual(sent,[peak,'warm']);
    r.enable(false);
  }
});

test('an interrupted joke, a nervous laugh and a missing pet do not prompt a grin',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const r=createCallReactions(), cues:string[]=[];
  r.enable(true);
  r.attach(async cue=>{cues.push(cue)});
  r.listen('We both cracked up.');
  await tick();
  r.interrupt();
  r.listen('Wait, our parrot is missing!');
  r.interpret('amused');
  r.playback(true);
  t.mock.timers.tick(4000);
  await tick();
  assert.deepEqual(cues,['amused','alarmed']);
  assert.equal(reactionFor('I was laughing nervously, lol'),'concerned');
  assert.equal(reactionFor('The bird is missing its tail feathers'),'neutral');
  r.enable(false);
});

test('a previous video tail ending cannot age or downgrade a new reaction before its reply',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const r=createCallReactions(), sent:string[]=[];
  r.enable(true);
  const stop=r.attach(async cue=>{sent.push(cue)});
  r.listen('We all cracked up!');
  r.playback(true);
  await tick();
  r.listen('She is missing!');
  await tick();
  r.playback(false); // the joke finished playing after the caller sent bad news
  t.mock.timers.tick(1800);
  await tick();
  assert.deepEqual(sent,['amused','alarmed']);
  r.playback(true);
  r.playback(false);
  await tick();
  assert.equal(sent.at(-1),'concerned');
  stop();
});

test('listening starts before the transcript, yields to a serious cue and preserves empathy',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const r=createCallReactions(), sent:string[]=[];
  r.enable(true);
  r.attach(async cue=>{sent.push(cue)});
  r.listen('We all cracked up!');
  await tick();
  r.attend();
  r.attend();
  await tick();
  r.preview('She ran into traffic!');
  t.mock.timers.tick(100);
  await tick();
  assert.deepEqual(sent,['amused','attentive','alarmed']);
  r.listen('She ran into traffic!');
  r.playback(true);
  r.playback(false);
  await tick();
  r.attend();
  await tick();
  assert.equal(sent.at(-1),'concerned');
  r.enable(false);
});

test('a delayed renderer keeps the laugh until returned speech, without replaying it in later sentences', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const r = createCallReactions(), cues: string[] = [];
  r.enable(true);
  r.attach(async cue => { cues.push(cue); });
  r.listen('Everybody was in stitches.');
  r.interpret('amused');
  await tick();
  t.mock.timers.tick(2600);
  const audible = r.whenHeard();
  t.mock.timers.tick(1100);
  await tick();
  assert.deepEqual(cues, ['amused']);
  audible();
  t.mock.timers.tick(1000);
  await tick();
  assert.deepEqual(cues, ['amused']);
  t.mock.timers.tick(350);
  r.reply('Wait till they see tomorrow’s agenda.');
  await tick();
  assert.deepEqual(cues, ['amused','warm']);
  r.enable(false);
});

test('an old audio onset cannot reset a new expression, even after reattaching', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const r = createCallReactions(), cues: string[] = [];
  r.enable(true);
  const send = async (cue:string) => { cues.push(cue); };
  r.attach(send);
  const old = r.whenHeard();
  r.listen('She is missing!');
  old();
  r.playback(false);
  await tick();
  assert.deepEqual(cues, ['alarmed']);
  const abandoned = r.whenHeard();
  r.enable(false);
  r.enable(true);
  r.attach(send);
  r.attend();
  abandoned();
  await tick();
  assert.deepEqual(cues, ['alarmed','attentive']);
  r.enable(false);
});

test('the same short follow-up means relief only after a scare, with a setback winning over the reunion', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const r = createCallReactions(), sent: string[] = [];
  r.enable(true);
  r.attach(async cue => { sent.push(cue); });
  r.listen('We found him!');
  assert.equal(r.reply('Tell me more.'), 'curious');
  r.listen('He went missing.');
  await tick();
  r.listen('Still no sign of him.');
  r.interpret('warm');
  await tick();
  assert.equal(sent.at(-1), 'concerned');
  r.listen('We found him!');
  r.interpret('warm');
  await tick();
  assert.equal(sent.at(-1), 'relieved');
  r.listen('He ran into traffic.');
  r.listen("We found him, but he isn't breathing.");
  await tick();
  assert.equal(sent.at(-1), 'alarmed');
  r.listen('They found him unconscious.');
  await tick();
  assert.equal(sent.at(-1), 'alarmed');
  r.listen('They found him dead.');
  r.interpret('warm');
  await tick();
  assert.equal(sent.at(-1), 'sad');
  r.enable(false);
});

test('a scare cuts through a joke and uncertainty does not bring the smile back', async () => {
  for (const text of [
    "We were all laughing but now she can't breathe.",
    'LOL my brother just got hit by a car.',
    "He collapsed and he won't wake up.",
  ]) assert.equal(reactionFor(text), 'alarmed', text);
  for (const text of [
    'My bird flew out the window and nobody can find him.',
    'Funny story, my puppy ran away and hasn’t come home.',
    'They laid me off this morning. Great news, right?',
  ]) assert.equal(reactionFor(text), 'concerned', text);
  for (const line of ["I hope they found him", 'What if we found him?', "He isn't back yet", 'Did they find him?']) {
    const r = createCallReactions(), sent: string[] = [];
    r.enable(true);
    r.attach(async cue => {sent.push(cue);});
    r.listen('My son is missing.');
    r.listen(line);
    await tick();
    assert.equal(sent.at(-1), 'concerned', line);
    r.enable(false);
  }
  assert.equal(reactionFor("I can't breathe from laughing!"), 'amused');
  assert.equal(reactionFor('We finally found the remote'), 'neutral');
  assert.equal(reactionFor('The stock market collapsed last year'), 'neutral');
});

test('a fresh punchline survives a generic friendly tag and does not repeat on recall',async()=>{
  const r=createCallReactions();
  r.enable(true);
  r.listen('The whole room burst out laughing!');
  r.interpret('warm');
  assert.equal(r.reply('That bird needs an agent.'),'amused');
  r.listen('What was the punchline?');
  assert.equal(r.reply('Call the fire department!'),'neutral');
  r.enable(false);
});

test('a scare changes from recoil to focused concern during a short reply and stays there',async t=>{
  const r=createCallReactions(), sent:string[]=[];
  r.enable(true);
  t.after(()=>r.enable(false));
  r.attach(async cue=>{sent.push(cue);});
  r.listen('My puppy ran into traffic!');
  r.whenHeard()(true);
  await tick();
  r.phraseBreak();
  await tick();
  assert.deepEqual(sent,['alarmed','concerned']);
  r.interpret('alarmed');
  r.reply('She is missing!');
  r.phraseBreak();
  r.playback(false);
  await tick();
  assert.deepEqual(sent,['alarmed','concerned'],'do not replay the shock');
  r.listen('We found her safe!');
  await tick();
  assert.equal(sent.at(-1),'relieved');
});

test('reply timing splits the voice wait from the avatar return once per turn',t=>{
  let now=0;
  const r=createCallReactions(()=>now);
  r.enable(true);
  t.after(()=>r.enable(false));
  r.listen('First line');
  now=910;
  const old=r.whenHeard();
  r.interrupt();
  r.listen('New topic');
  now+=1160;
  const fresh=r.whenHeard();
  now+=120;
  old(true);
  now+=750;
  fresh(true);
  now+=200;
  r.whenHeard()(true);
  assert.equal(r.replyMs(),2030);
  assert.equal(r.voiceMs?.(),1160);
  r.listen('Another');
  assert.equal(r.voiceMs(),undefined);
  now+=400;
  r.whenHeard()(false);
  assert.equal(r.voiceMs(),undefined);
});

test('short redials rotate accepted postures without carrying over the previous emotion',async t=>{
  const call=createCallReactions();
  const poses:string[]=[];
  t.after(()=>call.enable(false));
  for (let i=0;i<3;i++) {
    call.enable(true);
    call.attach(async (cue,_,pose)=>{poses.push(cue+pose);});
    await tick();
    assert.equal(poses.length,i,'no reaction from a previous call');
    call.listen('She is missing!');
    await tick();
    call.enable(false);
  }
  assert.deepEqual(poses,['alarmed0','alarmed1','alarmed2']);
});

test('first speech pause can change posture before delayed audio returns, once per turn', async t => {
  let now=0;
  const r=createCallReactions(()=>now), poses:string[]=[];
  t.after(()=>r.enable(false));
  r.enable(true);
  r.attach(async (cue,_,pose)=>{poses.push(cue+pose);});
  r.listen('She ran into traffic!', true);
  await tick();
  r.phraseBreak(); // old audio from the previous turn
  await tick();
  assert.deepEqual(poses,['alarmed0']);
  now=460;
  const hear=r.whenHeard();
  now=1960;
  r.phraseBreak();
  await tick();
  assert.deepEqual(poses,['alarmed0','concerned0']);
  now=2420;
  hear(true);
  r.phraseBreak();
  await tick();
  assert.equal(r.replyMs(),2420);
  assert.deepEqual(poses,['alarmed0','concerned0']);
  r.interrupt();
  r.listen('Tell me about your day',true);
  await tick();
  const next=r.whenHeard();
  await tick();
  r.phraseBreak();
  await tick();
  assert.deepEqual(poses.slice(-3),['attentive0','conversational0','conversational1']);
  next(true);
  await tick();
  assert.equal(poses.length,5);
});

test('fresh call windows can vary the initial posture without storing any dialogue or emotion', async t=>{
  const poses:string[]=[];
  for (const seed of [2,0,1]) {
    const call=createCallReactions(undefined,seed);
    t.after(()=>call.enable(false));
    call.enable(true);
    call.attach(async (cue,_,pose)=>{poses.push(cue+pose);});
    call.listen('I am worried');
    await tick();
    call.enable(false);
  }
  assert.deepEqual(poses,['concerned2','concerned0','concerned1']);
});

test('a laugh or relief can resolve into a warm posture on a second clause before playout catches up',async t=>{
  for (const [line,cue] of [['We both cracked up!','amused'],['We found him safe!','relieved']] as const) {
    let now=0;
    const r=createCallReactions(()=>now), poses:string[]=[];
    t.after(()=>r.enable(false));
    r.enable(true);
    r.attach(async (reaction,_,pose)=>{poses.push(reaction+pose);});
    r.listen(line,true);
    await tick();
    now=450;
    const hear=r.whenHeard();
    now=700;
    r.phraseBreak();
    await tick();
    assert.deepEqual(poses,[cue+'0'],'the initial emotion needs time to register');
    now=1980;
    r.phraseBreak();
    await tick();
    assert.deepEqual(poses,[cue+'0','warm0']);
    now=2410;
    hear(true);
    r.interpret(cue);
    r.phraseBreak();
    await tick();
    assert.deepEqual(poses,[cue+'0','warm0'],'a late final transcript must not repeat the peak');
    assert.equal(r.replyMs(),2410);
    r.interrupt();
    r.listen('We just had an accident.',true);
    await tick();
    assert.ok(!poses.at(-1)?.startsWith('warm'));
  }
});

test('a long story can make a second distinct posture change on emphasis without looping',async t=>{
  let now=0;
  const r=createCallReactions(()=>now),poses:string[]=[];
  r.enable(true);
  t.after(()=>r.enable(false));
  r.attach(async (cue,_,pose)=>{poses.push(cue+pose);});
  r.listen('Tell the story back to me in three sentences.',true);
  await tick();
  r.whenHeard()(true);
  await tick();
  now=1800;
  r.phraseBreak();
  await tick();
  now=3400;
  r.phraseBreak();
  await tick();
  assert.deepEqual(poses,['attentive0','conversational0','conversational1']);
  now=10400;
  await tick();
  assert.equal(poses.length,3,'a clock tick alone is not a cue');
  r.phraseBreak();
  await tick();
  assert.equal(poses.at(-1),'conversational2');
  now=24500;
  r.phraseBreak();
  await tick();
  assert.equal(poses.length,4,'no repeated cycle');
  r.interrupt();
  r.listen('I am worried about my friend.',true);
  await tick();
  now=35000;
  r.phraseBreak();
  await tick();
  assert.equal(poses.at(-1),'concerned0','no carryover before the next reply');
});

test('one speech accent releases to the same posture and gives way immediately to distress',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  let now=0;
  const r=createCallReactions(()=>now), sent:string[]=[];
  r.enable(true);
  t.after(()=>r.enable(false));
  r.attach(async (cue,_,pose,gesture=false)=>{sent.push(cue+pose+(gesture?' accent':''));});
  r.listen('Tell me about the garden.',true);
  await tick();
  r.whenHeard()(true);
  await tick();
  now=2000;
  r.phraseBreak();
  await tick();
  assert.equal(sent.at(-1),'conversational1 accent');
  t.mock.timers.tick(1800);
  await tick();
  assert.equal(sent.at(-1),'conversational1');
  now=10500;
  r.phraseBreak();
  await tick();
  assert.equal(sent.at(-1),'conversational2');
  r.interrupt();
  r.listen('That is so kind of you.',true);
  r.whenHeard()(true);
  now=13000;
  r.phraseBreak();
  await tick();
  assert.equal(sent.filter(c=>c.includes('accent')).length,1,'no rapid repeats across turns');
  r.interrupt();
  r.listen('Tell me more',true);
  r.whenHeard()(true);
  now=24000;
  r.phraseBreak();
  await tick();
  assert.equal(sent.at(-1),'curious2 accent','a new mood should not repeat the previous shoulder movement');
  r.interrupt();
  r.listen('She ran into traffic!',true);
  r.whenHeard()(true);
  await tick();
  t.mock.timers.tick(3000);
  r.phraseBreak();
  await tick();
  assert.deepEqual(sent.slice(-2),['alarmed0','concerned0']);
});

test('long warm replies vary at a later phrase without restarting the gesture',async t=>{
  let now=0;
  const r=createCallReactions(()=>now), sent:string[]=[];
  r.enable(true);
  t.after(()=>r.enable(false));
  r.attach(async (cue,_,pose,accent=false)=>{sent.push(cue+pose+(accent?' accent':''));});
  r.listen('Thank you',true);
  r.whenHeard()(true);
  await tick();
  now=2100;
  r.phraseBreak();
  await tick();
  now=9400;
  r.phraseBreak();
  await tick();
  assert.deepEqual(sent,['warm0','warm1 accent','warm2']);
});

test('sustained smile in a serious listening pause corrects once and never outruns the rescue',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  let now=0;
  const r=createCallReactions(()=>now), sent:string[]=[];
  r.enable(true);
  t.after(()=>r.enable(false));
  r.attach(async (cue,_,pose,gesture)=>{sent.push(cue+pose+(gesture?' accent':''))});
  r.listen('Wait, this is serious. Milo ran into traffic. We’ve been looking for him and he’s still missing.',true);
  await tick();
  r.whenHeard()(true);
  now=1600;
  r.phraseBreak();
  await tick();
  assert.deepEqual(sent,['alarmed0','concerned0']);
  assert.equal(r.watchExpression(),false);
  r.playback(false);
  await tick();
  assert.equal(r.watchExpression(),true);
  const frame=(score:number)=>{ now+=200; r.observeSmile(now,score); };
  frame(.8);frame(.9);frame(.12);
  await tick();
  assert.equal(sent.length,2);
  frame(.8);frame(.9);frame(.8);
  await tick();
  assert.deepEqual(sent,['alarmed0','concerned0','concerned1']);
  assert.equal(r.watchExpression(),false);
  for(let i=0;i<10;i++)frame(.8);
  t.mock.timers.tick(6100);
  await tick();
  assert.equal(sent.length,3);
  r.listen('We found him safe!',true);
  for(let i=0;i<4;i++)frame(.95);
  await tick();
  assert.equal(sent.at(-1),'relieved0');
  assert.equal(r.watchExpression(),false);
});
test('an old smile sample, a stale worker result or a missing face never drives a new reaction',async t=>{
  let now=500;
  const r=createCallReactions(()=>now),sent:string[]=[];
  r.enable(true);
  t.after(()=>r.enable(false));
  r.attach(async cue=>{sent.push(cue)});
  r.listen('I just lost my job.',true);
  r.interpret('sad');
  r.whenHeard()(true);
  r.playback(false);
  await tick();
  const count=sent.length;
  for(const [at,score] of [[100,.9],[300,.9],[600,.9],[800,.8],[1000,NaN],[1200,.9],[1850,.9],[2050,.9]]) {
    now=Math.max(now,at);r.observeSmile(at,score);
  }
  await tick();
  assert.equal(sent.length,count);
  r.interrupt();
  assert.equal(r.watchExpression(),false);
});

test('the second clause after laughter gets one short shoulder movement even before playout',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  let now=0;
  const r=createCallReactions(()=>now), poses:string[]=[];
  r.enable(true);
  t.after(()=>r.enable(false));
  r.attach(async (cue,_,pose,gesture)=>{poses.push(cue+pose+(gesture?' accent':''));});
  r.listen('We both cracked up!',true);
  await tick();
  const hear=r.whenHeard();
  now=1550;
  r.phraseBreak();
  await tick();
  assert.equal(poses.at(-1),'warm0 accent');
  hear(true);
  r.sustainedSpeech();
  await tick();
  t.mock.timers.tick(1500);
  await tick();
  assert.deepEqual(poses,['amused0','warm0 accent','warm0']);
  r.interrupt();
  now=22000;
  r.listen('She ran into traffic!',true);
  r.whenHeard()(true);
  r.sustainedSpeech();
  await tick();
  assert.equal(poses.filter(p=>p.includes('accent')).length,1);
});

test('continuous speech permits a single shift but never drives idle or interrupted motion',async t=>{
  const r=createCallReactions(), poses:string[]=[];
  r.enable(true);
  t.after(()=>r.enable(false));
  r.attach(async (cue,_,pose,gesture)=>{poses.push(cue+pose+(gesture?' accent':''));});
  r.listen('Tell me about the garden.',true);
  await tick();
  r.sustainedSpeech();
  assert.ok(!poses.some(p=>p.includes('accent')));
  r.whenHeard()(true);
  await tick();
  r.sustainedSpeech();
  await tick();
  assert.equal(poses.at(-1),'conversational1 accent');
  r.sustainedSpeech();
  r.interrupt();
  r.sustainedSpeech();
  await tick();
  assert.equal(poses.filter(p=>p.includes('accent')).length,1);
});

test('a listening preview or another audio segment cannot confirm a timing change twice for the same reply',async t=>{
  const r=createCallReactions();
  r.enable(true);
  t.after(()=>r.enable(false));
  r.listen('First turn',true);
  const id=r.replyId();
  r.whenHeard()(true);
  r.playback(false);
  r.whenHeard()(true);
  r.playback(false);
  r.attend();
  assert.equal(r.replyId(),id);
  r.listen('Next turn',true);
  assert.notEqual(r.replyId(),id);
});

test('close framing allows the next shoulder movement sooner without repeating during rapid turns',async t=>{
  for(const close of [true,false]){
    let now=0,accents=0;
    const r=createCallReactions(()=>now);
    r.enable(true);
    t.after(()=>r.enable(false));
    r.attach(async (_cue,_signal,_pose,gesture)=>{if(gesture)accents++;},close);
    for(const time of [0,5000,13000]){
      now=time;
      r.listen('Tell me about the garden.',true);
      r.whenHeard()(true);
      await tick();
      r.phraseBreak();
      await tick();
      r.interrupt();
      await tick();
    }
    assert.equal(accents,close?2:1);
  }
});

test('a continuing story gets one quiet listening shift before the reply, and yields to distress',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  let now=0;
  const r=createCallReactions(()=>now);
  const moves:string[]=[];
  r.enable(true);
  t.after(()=>r.enable(false));
  r.attach(async (cue,_,pose,gesture)=>{moves.push(cue+pose+(gesture?' accent':''));},true);
  r.attend();
  await tick();
  r.preview('I was on my way');
  now=3100;
  r.preview('I was on my way');
  await tick();
  assert.deepEqual(moves,['attentive0'],'no movement for a repeated partial');
  r.preview('I was on my way to the office with a friend');
  await tick();
  now=6500;
  r.preview('I was on my way to the office with a friend when I noticed a van');
  await tick();
  assert.deepEqual(moves,['attentive0','attentive1']);
  r.preview('My friend ran into traffic!');
  t.mock.timers.tick(90);
  await tick();
  assert.equal(moves.at(-1),'alarmed0');
  r.preview('I was on my way to the office with a friend when I noticed a van passing us');
  await tick();
  assert.equal(moves.length,3);
});

test('a close-up can follow the first stressed word before video returns without replaying it',async t=>{
  const {VideoTurn}=await import('./videoTurn');
  for (const scenario of ['close','wide','alarm','silence','interrupted']) {
    const r=createCallReactions();
    const cues:string[]=[];
    r.enable(true);
    t.after(()=>r.enable(false));
    r.attach(async (cue,_,pose,gesture)=>{cues.push(cue+(gesture?' accent':''));},scenario!=='wide');
    r.listen(scenario==='alarm'?'She ran into traffic!':'Tell me about the garden.',true);
    await tick();
    const turn=new VideoTurn(()=>{},active=>{if(active)r.whenHeard();},24000,
      ()=>r.phraseBreak(),()=>r.sustainedSpeech(),()=>r.openingEmphasis());
    const feed=(count:number,peak:number)=>{for(let n=0;n<count;n++)turn.read(new ArrayBuffer(960),peak,true);};
    feed(27,.08);
    await tick();
    feed(7,.01);
    feed(1,.12);
    assert.ok(!cues.some(c=>c.includes('accent')));
    if (scenario==='interrupted') r.interrupt();
    feed(6,scenario==='silence'?0:.1);
    await tick();
    assert.deepEqual(cues.filter(c=>c.includes('accent')),scenario==='close'?['conversational accent']:[],scenario);
    if(scenario==='close'){
      feed(150,.1);
      r.playback(true);
      await tick();
      assert.equal(cues.length,3);
    }
    if(scenario==='alarm')assert.deepEqual(cues,['alarmed']);
  }
});
