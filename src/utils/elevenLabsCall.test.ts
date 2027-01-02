import { hostedDelivery, HostedDeliveryStream } from './hostedDelivery';

test('the first complete audio cue reaches the face even before the first spoken word', () => {
  for (const [tag, reaction] of [['chuckles','playful'],['laughs','amused'],['sad','sad'],['worried','concerned']]) {
    const stream = new HostedDeliveryStream();
    const part = (text: string) => stream.part({event_id:1,type:'delta',text});
    stream.part({event_id:1,type:'start',text:''});
    assert.equal(part('[' + tag.slice(0,3)), undefined);
    assert.deepEqual(part(tag.slice(3) + ']'), { reaction });
    assert.equal(part(' Hey'), undefined);
    assert.equal(stream.finish(1), reaction);
  }
  assert.equal(hostedDelivery('[laughs softly] Hey.').reaction, 'playful');
  assert.equal(hostedDelivery('[worried] Hey. [chuckles]').reaction, 'concerned');
  assert.deepEqual(hostedDelivery('[chuckles](url)'), {text:'[chuckles](url)',reaction:undefined});
});
import test from 'node:test';
import assert from 'node:assert/strict';
import { ElevenLabsCall } from './elevenLabsCall';

function permission(t: any, getUserMedia: () => Promise<any>) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: { getUserMedia } } });
  t.after(() => original ? Object.defineProperty(globalThis, 'navigator', original) : Reflect.deleteProperty(globalThis, 'navigator'));
}
const callbacks = () => ({ state: (_: string) => {}, error: (_: string) => {}, message: (_: any) => {}, metric: (_: any) => {}, tool: async () => ({}) });
test('muting an ElevenLabs reply marks its transcript, and typed echoes do not duplicate history', async t => {
  permission(t, async () => ({ getTracks: () => [{ stop() {} }] }));
  const messages:any[]=[],sent:string[]=[],metrics:any[]=[];let options:any;
  const call=new ElevenLabsCall({...callbacks(),message:m=>messages.push(m),metric:m=>metrics.push(m)},async value=>{
    options=value;return {endSession:async()=>{},setMicMuted(){},setVolume(){},sendUserMessage:(text:string)=>sent.push(text)};
  });
  await call.start(async()=>({token:'fixture'}));options.onConnect({conversationId:'fixture'});
  options.onMessage({role:'agent',source:'ai',message:'A long answer.',event_id:4});options.onModeChange({mode:'speaking'});
  call.interrupt();assert.match(messages.at(-1).content,/interrupted/);
  assert.equal(call.sendText('هلأ نحكي عربي'),true);
  assert.equal(call.sendText('duplicate'),false);
  options.onModeChange({mode:'listening'});
  assert.deepEqual(sent,['هلأ نحكي عربي']);
  options.onMessage({role:'user',source:'user',message:'هلأ نحكي عربي',event_id:5});
  options.onMessage({role:'user',source:'user',message:'هلأ نحكي عربي',event_id:5});
  assert.equal(messages.filter(m=>m.role==='user').length,1);
  options.onModeChange({mode:'speaking'});options.onModeChange({mode:'listening'});options.onModeChange({mode:'speaking'});
  assert.equal(metrics.filter(m=>m.event==='text_to_speaking').length,1);
  options.onModeChange({mode:'listening'});assert.equal(call.sendText('second turn'),true);
  options.onMessage({role:'user',source:'user',message:'هلأ نحكي عربي',event_id:5});
  options.onMessage({role:'user',source:'user',message:'second turn',event_id:6});
  assert.equal(messages.filter(m=>m.role==='user').length,2);
  assert.ok(metrics.some(m=>m.event==='playback_muted'));call.end();
  assert.equal(call.sendText('late'),false);
});
test('denied microphone never creates or authenticates a hosted call', async t => {
  permission(t, async () => { throw new Error('Microphone permission denied'); });
  let authenticated = 0, connected = 0; const states: string[] = [], errors: string[] = [];
  const call = new ElevenLabsCall({ ...callbacks(), state: s => states.push(s), error: e => errors.push(e) }, async () => { connected++; return {} as any; });
  await call.start(async () => { authenticated++; return {}; });
  assert.equal(authenticated, 0); assert.equal(connected, 0); assert.equal(states.at(-1), 'idle'); assert.match(errors[0], /permission/i);
});
test('hangup during authentication prevents a late SDK connection and stops preflight tracks', async t => {
  let stops = 0, resolve: (value: any) => void = () => {}, connected = 0;
  permission(t, async () => ({ getTracks: () => [{ stop: () => stops++ }] }));
  const call = new ElevenLabsCall(callbacks(), async () => { connected++; return {} as any; });
  const started = new Promise<void>(r => { resolve = r; });
  let finish: (value: any) => void = () => {};
  const pending = call.start(async () => { resolve(undefined); return await new Promise(r => { finish = r; }); });
  await started; call.end(); finish({ token: 'late' }); await pending;
  assert.equal(stops, 1); assert.equal(connected, 0);
});
test('transcripts correct in place; ended calls reject late events and tools', async t => {
  permission(t, async () => ({ getTracks: () => [{ stop() {} }] }));
  const messages: any[] = []; let options: any, ends = 0, tools = 0, mic: boolean | undefined;
  const session = { endSession: async () => { ends++; }, setMicMuted: (value: boolean) => { mic = value; }, setVolume: () => {} };
  const call = new ElevenLabsCall({ ...callbacks(), message: m => messages.push(m), tool: async () => { tools++; return {}; } }, async value => { options = value; return session; });
  await call.start(async () => ({ token: 'token', dynamicVariables: { call_context: '{}' }, userId: 'hashed' }));
  assert.equal(options.connectionType, 'webrtc'); assert.equal(options.conversationToken, 'token'); assert.equal(options.overrides, undefined);
  options.onMessage({ role: 'agent', source: 'ai', message: 'Hello there', event_id: 3 });
  options.onAgentResponseCorrection({ event_id: 3, original_agent_response: 'Hello there', corrected_agent_response: 'Hello' });
  assert.equal(messages[0].id, messages[1].id); assert.match(messages[1].content, /^Hello\n/);
  call.mute(true); assert.equal(mic, true);
  call.end(); call.end();
  options.onMessage({ role: 'user', source: 'user', message: 'late', event_id: 4 });
  await options.clientTools.ask_studio({ request: 'late' });
  assert.equal(messages.length, 2); assert.equal(ends, 1); assert.equal(tools, 0);
});

test('restart targets only new call audio and reports blocked or missing playback', async t => {
  permission(t, async () => ({ getTracks: () => [] }));
  class Stream { getAudioTracks() { return [{readyState:'live'}]; } }
  let starts = 0, volume = 0, blocked = true;
  const player = {style:{display:'none'},srcObject:new Stream(),muted:true,paused:true,
    play:async()=>{ starts++; if(blocked) throw new DOMException('Denied','NotAllowedError'); }};
  const players = [{...player,play:async()=>{assert.fail('unrelated audio')}} as typeof player];
  for (const [key,value] of Object.entries({document:{querySelectorAll:()=>players},MediaStream:Stream})) {
    const before=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>before ? Object.defineProperty(globalThis,key,before) : Reflect.deleteProperty(globalThis,key));
  }
  const call = new ElevenLabsCall(callbacks(),async options=>{
    options.onConnect?.({conversationId:'fixture'});
    return {setVolume: v=>{volume=v.volume;},setMicMuted(){},endSession:async()=>{}};
  });
  await call.start(async()=>({token:'fixture'}));
  assert.equal(await call.restoreAudio(),'missing');
  players.push(player);
  assert.equal(await call.restoreAudio(),'blocked');
  blocked=false;
  assert.equal(await call.restoreAudio(),'playing');
  assert.equal(player.muted,false);
  assert.equal(volume,1);
  call.end();
  assert.equal(await call.restoreAudio(),'ended');
  assert.equal(starts,2);
});

test('send once while speaking, stop previous playback and retain cues without printing them', async t => {
  permission(t,async()=>({getTracks:()=>[]}));
  const messages:any[]=[],sent:string[]=[],levels:number[]=[],emotions:string[]=[];
  let options:any;
  const call=new ElevenLabsCall({...callbacks(),message:m=>messages.push(m),reaction:r=>emotions.push(r)},async o=>{
    options=o;
    o.onConnect?.({conversationId:'fixture'});
    return {endSession:async()=>{},setMicMuted(){},setVolume:x=>levels.push(x.volume),sendUserMessage:text=>sent.push(text)};
  });
  call.prepareVideo(Promise.resolve());
  await call.start(async()=>({token:'fixture'}));
  options.onMessage({role:'agent',message:'[amused] Nice! [warm] How?',event_id:4});
  options.onModeChange({mode:'speaking'});
  assert.equal(call.sendText('But he is missing!'),true);
  assert.equal(call.sendText('duplicate'),false);
  assert.deepEqual(sent,['But he is missing!']);
  assert.match(messages[1].content,/interrupted/);
  assert.equal(messages[0].content,'Nice! How?');
  options.onInterruption({event_id:4});
  options.onModeChange({mode:'listening'});
  options.onMessage({role:'user',message:'But he is missing!',event_id:5});
  options.onMessage({role:'agent',message:'[soft] Oh no. [concerned] Is he safe?',event_id:6});
  options.onModeChange({mode:'speaking'});
  options.onModeChange({mode:'listening'});
  assert.deepEqual(levels,[0,1]);
  assert.deepEqual(emotions,['amused','concerned']);
  assert.equal(messages.filter(m=>m.role==='user').length,1);
  assert.equal(messages.at(-1).content,'Oh no. Is he safe?');
  assert.ok(call.sendText('[warm] stays in user text.'));
  assert.equal(messages.at(-1).content,'[warm] stays in user text.');
  call.end();
});

test('video input waits for the avatar and respects a requested mute or hangup',async t=>{
  permission(t,async()=>({getTracks:()=>[]}));
  for (const action of ['talk','mute','hangup']) {
    const states:string[]=[],mutes:boolean[]=[],texts:string[]=[];
    let options:any;
    let settle!: () => void;
    const ready = new Promise<void>(resolve => { settle = resolve; });
    const call=new ElevenLabsCall({...callbacks(),state:s=>states.push(s),message:m=>texts.push(m.content)},async o=>{
      options=o;
      const session={endSession:async()=>{},setMicMuted:(value:boolean)=>mutes.push(value),setVolume(){},sendUserMessage(){}};
      options.onConversationCreated(session);
      o.onConnect?.({conversationId:'fixture'});
      return session;
    });
    call.prepareVideo(ready);
    await call.start(async()=>({token:'fixture'}));
    options.onMessage({role:'user',message:'background before video'});
    assert.equal(call.sendText('premature'),false);
    assert.deepEqual(mutes,[true]);
    assert.deepEqual(texts,[]);
    assert.deepEqual(states,[]);
    if(action==='mute')call.mute(true);
    if(action==='hangup')call.end();
    settle();
    await ready;
    assert.equal(mutes.at(-1),action!=='talk');
    assert.equal(states.at(-1),action==='hangup'?'idle':'listening');
    call.end();
  }
});

test('host can replace a reply without sending listening between the two answers',async t=>{
  permission(t,async()=>({getTracks:()=>[]}));
  let options:any;
  const states:string[]=[],levels:number[]=[];
  const call=new ElevenLabsCall({...callbacks(),state:s=>states.push(s)},async o=>{
    options=o;
    o.onConnect?.({conversationId:'fixture'});
    return {endSession:async()=>{},setMicMuted(){},setVolume:x=>levels.push(x.volume),sendUserMessage(){}};
  });
  await call.start(async()=>({token:'fixture'}));
  options.onMessage({role:'agent',message:'First response',event_id:1});
  options.onModeChange({mode:'speaking'});
  assert.ok(call.sendText('Hold on'));
  options.onMessage({role:'agent',message:'Go ahead',event_id:2});
  options.onModeChange({mode:'listening'});
  assert.deepEqual(levels,[0,1]);
  assert.equal(states.at(-1),'listening');
  assert.ok(call.sendText('Next turn'));
  call.end();
});

test('video ignores a silence marker and holds old audio through listening until the new answer begins',async t=>{
  permission(t,async()=>({getTracks:()=>[]}));
  for(const first of ['message','audio']){
    const levels:number[]=[],messages:string[]=[],states:string[]=[];
    let options:any;
    const call=new ElevenLabsCall({...callbacks(),state:s=>states.push(s),message:m=>messages.push(m.content)},async o=>{
      options=o;
      o.onConnect?.({conversationId:'fixture'});
      return {endSession:async()=>{},setMicMuted(){},setVolume:x=>levels.push(x.volume),sendUserMessage(){}};
    });
    call.prepareVideo(Promise.resolve());
    await call.start(async()=>({token:'fixture'}));
    options.onMessage({role:'user',message:'...',event_id:1});
    options.onMessage({role:'agent',message:'[pause] . . .',event_id:10});
    assert.deepEqual(messages,[]);
    assert.equal(states.at(-1),'listening');
    options.onMessage({role:'agent',message:'A long story.',event_id:2});
    options.onModeChange({mode:'speaking'});
    assert.equal(call.sendText('Wait!'),true);
    options.onModeChange({mode:'listening'});
    options.onInterruption({event_id:2});
    options.onMessage({role:'agent',message:'[warm] …',event_id:11});
    options.onMessage({role:'user',message:'...',event_id:12});
    assert.equal(messages.at(-1),'Wait!');
    assert.deepEqual(levels,[0]);
    assert.equal(states.at(-1),'thinking');
    const answer=()=>options.onMessage({role:'agent',message:'What happened?',event_id:3});
    const speech=()=>options.onModeChange({mode:'speaking'});
    if(first==='message')answer();else speech();
    assert.deepEqual(levels,[0,1]);
    if(first==='message')speech();else answer();
    options.onModeChange({mode:'listening'});
    assert.equal(states.at(-1),'listening');
    assert.ok(call.sendText('...'));
    assert.equal(messages.at(-1),'...');
    call.end();
  }
});

test('a delivery shift can override a playful opening without removing real brackets',async()=>{
  assert.deepEqual(hostedDelivery('[chuckling] Oh! [worried] Where is she? [soft] Tell me.'),{
    text:'Oh! Where is she? Tell me.',reaction:'concerned',
  });
  assert.deepEqual(hostedDelivery('[sighs in relief] Good. [report](url) [draft]'),{
    text:'Good. [report](url) [draft]',reaction:'relieved',
  });
  assert.deepEqual(hostedDelivery('[laughs] Who gave him the mic?'),{
    text:'Who gave him the mic?',reaction:'amused',
  });
});

test('a typed turn cuts pending video even when the host has returned to listening',async t=>{
  const {AvatarPlayback}=await import('./avatarPlayback');
  const {VideoTurn}=await import('../components/call-avatar/videoTurn');
  permission(t,async()=>({getTracks:()=>[]}));
  class Remote {getAudioTracks(){return [{readyState:'live'}];}}
  const player = {srcObject:new Remote(),style:{display:'none'},volume:1,muted:false} as unknown as HTMLAudioElement;
  const players: HTMLAudioElement[]=[];
  for (const [key,value] of Object.entries({MediaStream:Remote, document:{querySelectorAll:()=>players}})) {
    const original=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>original?Object.defineProperty(globalThis,key,original):Reflect.deleteProperty(globalThis,key));
  }
  let options:any, cuts=0;
  const sent:string[]=[], messages:string[]=[];
  const call=new ElevenLabsCall({...callbacks(),message:m=>messages.push(m.content)},async o=>{
    options=o;
    o.onConnect?.({conversationId:'fixture'});
    return {endSession:async()=>{},setVolume(){},setMicMuted(){},sendUserMessage:text=>sent.push(text)};
  });
  call.prepareVideo(Promise.resolve());
  await call.start(async()=>({token:'fixture'}));
  players.push(player);
  const commands:string[]=[];
  const turn=new VideoTurn(p=>commands.push((p as {command:string}).command),()=>{},24000);
  const route=new AvatarPlayback({player},()=>{},()=>{cuts++;turn.interrupt()},undefined,()=>turn.playbackPending);
  function sentence() {
    turn.read(new ArrayBuffer(960),0.2);
    for(let i=0;i<16;i++) turn.read(new ArrayBuffer(960),0,false);
    assert.equal(commands.at(-1),'audio_end');
  }
  t.after(()=>{route.close();call.end()});
  options.onModeChange({mode:'speaking'});
  options.onMessage({role:'agent',message:'Where was she last seen?',event_id:1});
  sentence();
  options.onModeChange({mode:'listening'});
  turn.finished();
  assert.ok(call.sendText('We found her.'));
  assert.equal(cuts,0,'the renderer acknowledged the entire answer');
  assert.equal(call.avatarOutput()?.hostFinished,true);
  assert.equal(player.volume,0);
  assert.equal(call.avatarOutput()?.player,player);
  options.onModeChange({mode:'speaking'});
  options.onMessage({role:'agent',message:'What a relief!',event_id:3});
  assert.ok(call.sendText('Wait, there is more.'));
  assert.equal(cuts,1);
  assert.equal(messages.filter(m=>m.includes('interrupted')).length,1);
  assert.deepEqual(sent,['We found her.','Wait, there is more.']);
  options.onModeChange({mode:'listening'});
  options.onModeChange({mode:'speaking'});
  options.onMessage({role:'agent',message:'Go on.',event_id:5});
  options.onModeChange({mode:'listening'});
  sentence();
  assert.ok(call.sendText('Actually, I need help.'));
  assert.equal(cuts,2);
  assert.equal(commands.at(-1),'interrupt');
  assert.equal(call.avatarOutput()?.suppressRelay,true);
  assert.equal(call.sendText('Duplicate'),false);
  options.onModeChange({mode:'speaking'});
  assert.ok(!call.avatarOutput()?.suppressRelay);
  sentence();
  turn.finished(true);
  assert.ok(turn.playbackPending);
  turn.finished();
  assert.ok(!turn.playbackPending);
});

test('an interrupted final stays canceled across streamed IDs, repeat finals and late speaker events',async t=>{
  const {AvatarPlayback}=await import('./avatarPlayback');
  permission(t,async()=>({getTracks:()=>[]}));
  class Remote {getAudioTracks(){return [{readyState:'live'}];}}
  const player={srcObject:new Remote(),style:{display:'none'},muted:false,volume:1} as unknown as HTMLAudioElement;
  const players:HTMLAudioElement[]=[];
  for(const [key,value] of Object.entries({MediaStream:Remote,document:{querySelectorAll:()=>players}})){
    const before=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{configurable:true,value});
    t.after(()=>before?Object.defineProperty(globalThis,key,before):Reflect.deleteProperty(globalThis,key));
  }
  let options:any,cuts=0,pending=false,failSend=false;
  const cues:string[]=[],rows:string[]=[],metrics:string[]=[];
  const call=new ElevenLabsCall({...callbacks(),metric:m=>metrics.push(m.event),reaction:c=>cues.push(c),message:m=>rows.push(m.content)},async o=>{
    options=o;
    o.onConnect?.({conversationId:'fixture'});
    return {endSession:async()=>{},setVolume(){},setMicMuted(){},
      sendUserMessage(){if(failSend)throw Error('offline')}};
  });
  call.prepareVideo(Promise.resolve());
  await call.start(async()=>({token:'fixture'}));
  players.push(player);
  const route=new AvatarPlayback({player},()=>{},()=>{cuts++;pending=false},undefined,()=>pending);
  t.after(()=>{route.close();call.end()});
  function answer(event_id:number,response_id:string,message:string) {
    options.onIncomingEvent({type:'agent_response',agent_response_event:{event_id,response_id}});
    options.onMessage({role:'agent',message,event_id});
  }
  const mode=(mode:string)=>options.onModeChange({mode});
  const held=()=>!!call.avatarOutput()?.suppressRelay;
  const partial=(text:string)=>options.onIncomingEvent({type:'tentative_user_transcript',
    tentative_user_transcription_event:{event_id:31,user_transcript:text}});
  options.onAgentChatResponsePart({type:'start',event_id:1,response_id:'joke',text:''});
  answer(5,'joke','[laughs] Milo runs the company.');
  mode('speaking');
  pending=true;
  failSend=true;
  assert.throws(()=>call.sendText('Stop'),/offline/);
  assert.equal(cuts,0);
  assert.equal(held(),false);
  failSend=false;
  assert.ok(call.sendText('Wait. He is missing.'));
  assert.equal(cuts,1);
  mode('listening');
  mode('speaking');
  assert.ok(held(),'active speaker flicker is not a new answer');
  assert.ok(!metrics.includes('text_to_speaking'),'ignore canceled audio in response time');
  answer(6,'joke','[laughs] Same joke sent late');
  options.onMessage({role:'agent',event_id:5,message:'[laughs] Duplicate final'});
  assert.ok(held());
  assert.deepEqual(cues,['amused']);
  assert.ok(!rows.some(row=>/sent late|Duplicate final/.test(row)));
  options.onAgentChatResponsePart({type:'start',event_id:11,response_id:'search',text:''});
  options.onAgentChatResponsePart({type:'delta',event_id:11,response_id:'search',text:'[worried] Where?'});
  assert.equal(held(),false);
  assert.equal(call.sendText('Wait. He is missing.'),false,'ignore duplicate while a streamed reply is starting');
  answer(12,'search','[worried] Where?');
  pending=true;
  options.onInterruption({event_id:5});
  assert.equal(cuts,1,'late acknowledgment must not silence the new answer');
  mode('listening');
  call.mute(true);
  partial('Stop');
  call.mute(false);
  partial('mm-hmm');
  assert.equal(cuts,1);
  partial('Wait a second');
  assert.equal(cuts,2,'an explicit spoken interruption stops queued video');
  assert.ok(held());
  options.onMessage({role:'user',message:'Wait a second',event_id:31});
  assert.equal(cuts,2);
  answer(32,'answer','Go ahead.');
  assert.equal(held(),false);
  mode('speaking');
  pending=true;
  options.onInterruption({event_id:33});
  mode('listening');
  assert.equal(cuts,3);
  assert.ok(held(),'old WebRTC packets cannot return after a provider interruption');
  options.onMessage({role:'user',message:'I have news',event_id:34});
  answer(35,'good','I am listening.');
  assert.equal(held(),false);
  pending=true;
  options.onMessage({role:'user',message:'We found him!',event_id:36});
  assert.equal(cuts,4,'a final caller turn must also interrupt a rendered tail without a partial');
  assert.ok(held());
  answer(37,'safe','[relieved] That is a relief.');
  assert.equal(held(),false);
  assert.deepEqual(cues,['amused','concerned','relieved']);
});

test('hosted video notices sustained speech before text, once per turn, never while muted or speaking',async t=>{
  permission(t,async()=>({getTracks:()=>[]}));
  for(const video of [true,false]){
    let options:any, attention=0;
    const call=new ElevenLabsCall({...callbacks(),attend:()=>attention++},async o=>{
      options=o;
      o.onConnect?.({conversationId:'fixture'});
      return {endSession:async()=>{},setMicMuted(){},setVolume(){}};
    });
    if(video)call.prepareVideo(Promise.resolve());
    await call.start(async()=>({token:'fixture'}));
    const scores=(...values:number[])=>values.forEach(vadScore=>options.onVadScore?.({vadScore}));
    scores(.99,.15,.01,.1);
    call.mute(true);
    scores(.98,.99,.9);
    call.mute(false);
    options.onModeChange({mode:'speaking'});
    scores(.98,.99);
    options.onModeChange({mode:'listening'});
    assert.equal(attention,0);
    scores(.82,.93,.99,.96,.96);
    assert.equal(attention,video?1:0);
    options.onMessage({event_id:1,role:'user',message:'My sister won!'});
    scores(.8,.9,.9);
    assert.equal(attention,video?1:0);
    options.onModeChange({mode:'speaking'});
    options.onModeChange({mode:'listening'});
    scores(.98,.99);
    call.end();
    scores(0,0,.98,.99);
    assert.equal(attention,video?2:0);
  }
});

test('video reacts to streamed voice cues without publishing uncommitted text or reviving an interrupted reply', async t => {
  permission(t, async () => ({getTracks: () => []}));
  let options: any;
  const cues: string[] = [], rows: string[] = [], early: string[] = [];
  const call = new ElevenLabsCall({
    ...callbacks(), message: m => rows.push(m.content), reaction: cue => cues.push(cue),
    previewReaction: (text, caller) => early.push((caller ? 'caller ' : 'agent ') + text),
    preview: () => assert.fail('interim words leaked to chat'),
  }, async o => {
    options = o;
    o.onConnect?.({conversationId:'fixture'});
    return {endSession:async()=>{},setMicMuted(){},setVolume(){},sendUserMessage(){}};
  });
  call.prepareVideo(Promise.resolve());
  await call.start(async()=>({token:'fixture'}));
  t.after(() => call.end());
  const part = (event_id: number, type: string, text: string) =>
    options.onAgentChatResponsePart?.({event_id, type, text, response_id: 'reply-' + event_id});
  assert.ok(call.sendText('Tell me a joke.'));
  part(11, 'start', '');
  part(11, 'delta', '[lau');
  assert.deepEqual(cues, []);
  part(11, 'delta', 'ghs] Wait,');
  part(11, 'delta', ' how many?');
  assert.deepEqual(cues, ['amused']);
  assert.deepEqual(rows, ['Tell me a joke.']);
  assert.deepEqual(early, []);
  options.onModeChange({mode:'speaking'});
  assert.ok(call.sendText('Actually, stop.'));
  part(11, 'delta', ' [sad] no');
  part(11, 'stop', '');
  part(12, 'start', '');
  part(12, 'delta', 'Are you okay?');
  options.onMessage({role:'agent',message:'[laughs] Old punchline',event_id:11});
  // The raw response id survives across parts even when the event number
  // changes. The SDK's normalized onMessage leaves that response id out.
  options.onIncomingEvent({type:'agent_response', agent_response_event:{event_id:118, response_id:'reply-11'}});
  options.onMessage({role:'agent',message:'[laughs] Another late packet',event_id:118});
  part(12, 'delta', ' [worried] What happened?');
  part(11, 'delta', ' [sad] too late');
  part(12, 'stop', '');
  assert.deepEqual(early, ['agent Are you okay?']);
  assert.deepEqual(cues, ['amused', 'concerned']);
  assert.equal(rows.length, 2);
  options.onIncomingEvent({type:'agent_response', agent_response_event:{event_id:120, response_id:'reply-12'}});
  options.onMessage({role:'agent',message:'Are you okay? [worried] What happened?',event_id:120});
  assert.deepEqual(rows,['Tell me a joke.', 'Actually, stop.', 'Are you okay? What happened?']);
  assert.deepEqual(cues, ['amused', 'concerned']);
  call.end();
  part(13, 'start', '');
  part(13, 'delta', '[laughs] Hello.');
  assert.equal(cues.length,2);
});

test('tentative caller words are only for live, unmuted video reactions and never create a turn', async t => {
  permission(t, async () => ({getTracks: () => []}));
  for (const video of [true, false]) {
    const early: string[] = [], rows: string[] = [];
    let options: any, ready!: () => void;
    const call = new ElevenLabsCall({
      ...callbacks(), message: m => rows.push(m.content), preview: () => assert.fail('partial displayed'),
      previewReaction: (text, caller) => { assert.ok(caller); early.push(text); },
    }, async o => {
      options = o;
      o.onConnect?.({conversationId:'fixture'});
      return {endSession:async()=>{},setMicMuted(){},setVolume(){}};
    });
    if (video) call.prepareVideo(new Promise(resolve => {ready=resolve;}));
    await call.start(async()=>({token:'fixture'}));
    const tentative = (user_transcript: unknown) => options.onIncomingEvent?.({type:'tentative_user_transcript',
      tentative_user_transcription_event:{user_transcript,event_id:1}});
    tentative('too soon');
    if (video) ready();
    await Promise.resolve();
    call.mute(true);
    tentative('mic off');
    call.mute(false);
    tentative(null);
    tentative('...');
    tentative('She ran into traffic');
    assert.deepEqual(rows, []);
    options.onMessage({role:'user',message:'She ran into traffic but she is safe now.',event_id:1});
    tentative('out of order');
    options.onModeChange({mode:'speaking'});
    tentative('echo');
    call.end();
    tentative('after hangup');
    assert.deepEqual(early,video ? ['She ran into traffic'] : []);
    assert.deepEqual(rows,['She ran into traffic but she is safe now.']);
  }
});

test('a laugh in a warm answer reaches the avatar unless the answer turns serious',()=>{
  assert.equal(hostedDelivery('[warm] Oh! [laughs] Perfect.').reaction,'amused');
  assert.deepEqual(hostedDelivery('[starts laughing] Wow! [worried] Are you OK?'),{text:'Wow! Are you OK?',reaction:'concerned'});
  assert.equal(hostedDelivery('[sad] Oh. [laughs] Hey.').reaction,'sad');
});

test('video recall provides only one requested saved reply in an active session and never forwards the archive',async t=>{
  permission(t, async () => ({getTracks:()=>[]}));
  let options:any;
  const call=new ElevenLabsCall(callbacks(),async value=>{
    options=value; return {endSession:async()=>{},setMicMuted(){},setVolume(){}};
  });
  const quote='Could you check the blue envelope?';
  call.prepareVideo(Promise.resolve());
  await call.start(async()=>({token:'video',dynamicVariables:{call_context:'{}'},videoQuotes:[quote,'another reply']}));
  t.after(()=>call.end());
  assert.doesNotMatch(JSON.stringify(options),/envelope|another reply/);
  const recall=options.clientTools.recall_video_reply;
  assert.deepEqual(JSON.parse(await recall({index:'q1'})),{quote});
  for (const index of ['q0','q3','__proto__','q1, q2',1,undefined]){
    assert.match(await recall({index}),/unavailable/i);
  }
  call.end();
  assert.match(await recall({index:'q1'}),/unavailable/i);
});

test('an interruption during actual avatar speech keeps a bounded, marked opening before the next turn',async t=>{
  permission(t,async()=>({getTracks:()=>[]}));
  class Remote {getAudioTracks(){return [{readyState:'live'}];}}
  const player={srcObject:new Remote(),style:{display:'none'},muted:false,volume:1} as unknown as HTMLAudioElement;
  const players:HTMLAudioElement[]=[];
  for(const [key,value] of Object.entries({MediaStream:Remote,document:{querySelectorAll:()=>players}})){
    const before=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>before?Object.defineProperty(globalThis,key,before):Reflect.deleteProperty(globalThis,key));
  }
  let now=0;
  t.mock.method(performance,'now',()=>now);
  let options:any, pending=false;
  const rows=new Map<string,string>();
  const call=new ElevenLabsCall({...callbacks(),message:m=>rows.set(m.id,m.content)},async o=>{
    options=o;
    o.onConnect?.({conversationId:'test'});
    return {endSession:async()=>{},setVolume(){},setMicMuted(){},sendUserMessage(){}};
  });
  call.prepareVideo(Promise.resolve());
  await call.start(async()=>({token:'fixture'}));
  players.push(player);
  const {AvatarPlayback}=await import('./avatarPlayback');
  const route=new AvatarPlayback({player},()=>{},()=>{pending=false},undefined,()=>pending);
  t.after(()=>{call.end();route.close()});
  const part=(event_id:number,type:string,text='')=>options.onAgentChatResponsePart({event_id,type,text,response_id:'r'+event_id});
  assert.ok(call.sendText('Guess what?'));
  part(1,'start');
  part(1,'delta','[chuckles] That little rascal stole the show. This sentence is still queued.');
  part(1,'stop');
  options.onModeChange({mode:'speaking'});
  pending=true;
  now=1600;
  const first=call.avatarOutput()?.onVideoSpeech;
  first?.();
  now=3200;
  assert.ok(call.sendText('Hold on'));
  assert.equal(rows.size,3);
  assert.match([...rows.values()][1],/^That little.*\n\[Voice reply interrupted.*approximate/i);
  assert.doesNotMatch([...rows.values()][1],/chuckles|queued|show/);
  assert.equal([...rows.values()][2],'Hold on');
  options.onIncomingEvent({type:'agent_response',agent_response_event:{event_id:16,response_id:'r1'}});
  options.onMessage({event_id:16,role:'agent',message:'[chuckles] That little rascal stole the show. This sentence is still queued.'});
  assert.equal(rows.size,3);
  assert.doesNotMatch([...rows.values()][1],/queued/);
  options.onAgentResponseCorrection({event_id:16,original_agent_response:'That little rascal stole the show. This sentence is still queued.',corrected_agent_response:'That little'});
  assert.equal(rows.size,3);
  assert.match([...rows.values()][1],/^That little\n\[Voice reply interrupted/);
  assert.doesNotMatch([...rows.values()][1],/approximate/);
  part(2,'start');
  part(2,'delta','You can tell me the rest of the story later.');
  options.onIncomingEvent({type:'agent_response',agent_response_event:{event_id:25,response_id:'r2'}});
  options.onMessage({event_id:25,role:'agent',message:'You can tell me the rest of the story later.'});
  pending=true;
  call.avatarOutput()?.onVideoSpeech?.();
  now+=1100;
  options.onModeChange({mode:'listening'});
  assert.ok(call.sendText('One more thing'));
  assert.equal(rows.size,5);
  assert.match([...rows.values()][3],/^You can….*\n\[Voice reply interrupted.*approximate/i);
  options.onIncomingEvent({type:'agent_response',agent_response_event:{event_id:26,response_id:'r2'}});
  options.onMessage({event_id:26,role:'agent',message:'Duplicate'});
  options.onAgentResponseCorrection({event_id:26,corrected_agent_response:'You can tell'});
  // Provider corrections can run ahead of the actual returned speech.
  assert.match([...rows.values()][3],/^You can…\n\[Voice reply interrupted.*approximate/);
  part(3,'start');
  part(3,'delta','These words never played.');
  first?.(); // stale return from the previous playback generation
  now+=1700;
  call.end();
  assert.equal(rows.size,5);
});

test('interrupted excerpts exclude a trailing uncompleted word, voice cues and unplayed silence',()=>{
  const d=new HostedDeliveryStream();
  d.part({event_id:2,type:'start',text:''});
  d.part({event_id:2,type:'delta',text:'[laughs] That little ca'});
  assert.equal(d.excerpt(0),undefined);
  assert.equal(d.excerpt(90),undefined);
  assert.equal(d.excerpt(5000)?.content,'That little…');
  d.abandon();
  assert.equal(d.excerpt(5000),undefined);
  d.part({event_id:3,type:'start',text:'[worried] ...'});
  assert.equal(d.excerpt(3000),undefined);
});

test('a laugh consumes part of the returned audio before the first words',()=>{
  const d=new HostedDeliveryStream();
  d.part({event_id:51,type:'start',text:'[laughs] Wait did he seriously take the whole plate?'});
  assert.equal(d.excerpt(840),undefined);
  assert.equal(d.excerpt(2250)?.content,'Wait did…');
});

test('video gives the host one private, bounded cue before a typed turn, preserving transcript and delivery on failure',async t=>{
  permission(t,async()=>({getTracks:()=>[]}));
  const sent:string[]=[],messages:any[]=[];
  let options:any;
  const call=new ElevenLabsCall({...callbacks(),message:m=>messages.push(m)},async o=>{
    options=o;
    o.onConnect?.({conversationId:'fixture'});
    return {endSession:async()=>{},setMicMuted(){},setVolume(){},
      sendContextualUpdate:(note:string)=>{sent.push(note); if(sent.length>2)throw Error('unavailable');},
      sendUserMessage:(text:string)=>sent.push(text)};
  });
  call.prepareVideo(Promise.resolve());
  await call.start(async()=>({token:'fixture'}));
  const first='Milo ran into traffic. We are already looking for him and he is still missing.';
  assert.ok(call.sendText(first));
  assert.equal(sent.length,2);
  assert.doesNotMatch(sent[0],/Milo|traffic|already looking/);
  assert.match(sent[0],/search/i);
  assert.equal(sent[1],first);
  assert.equal(messages.length,1);
  options.onMessage({role:'user',message:first,event_id:1});
  options.onModeChange({mode:'speaking'});
  options.onMessage({role:'agent',message:'Stay safe.',event_id:2});
  options.onModeChange({mode:'listening'});
  assert.ok(call.sendText('Tell the story back to me in three sentences.'));
  assert.match(sent[2],/duration/i);
  assert.equal(sent[3],'Tell the story back to me in three sentences.');
  await call.end();
});

test('a video reply can guide the next spoken turn without sending tentative words or extra messages',async t=>{
  permission(t,async()=>({getTracks:()=>[]}));
  for(const video of [true,false]){
    const notes:string[]=[];
    let options:any;
    const call=new ElevenLabsCall(callbacks(),async o=>{
      options=o;
      o.onConnect?.({conversationId:'fixture'});
      return {endSession:async()=>{},setMicMuted(){},setVolume(){},sendContextualUpdate:(s:string)=>notes.push(s)};
    });
    if(video)call.prepareVideo(Promise.resolve());
    await call.start(async()=>({token:'fixture'}));
    options.onIncomingEvent({type:'tentative_user_transcript',tentative_user_transcription_event:{event_id:1,user_transcript:'Milo ran into traffic'}});
    assert.equal(notes.length,0);
    options.onMessage({role:'agent',event_id:2,message:'Okay, no jokes. Is anyone looking for Milo and where did he go?'});
    options.onMessage({role:'agent',event_id:2,message:'Okay, no jokes. Is anyone looking for Milo and where did he go?'});
    assert.equal(notes.length,video?1:0);
    if(video){assert.doesNotMatch(notes[0],/Milo/);assert.match(notes[0],/question/i);}
    for(let i=0;i<2;i++)
      options.onMessage({role:'user',event_id:3,message:"Milo ran into traffic. We're already looking for him."});
    assert.equal(notes.length,video?2:0);
    if(video){
      assert.match(notes[1],/search in progress.*statement/i);
      assert.doesNotMatch(notes[1],/Milo|traffic/);
    }
    await call.end();
  }
});

test('video context treats a threat differently from the caller looking for someone', async()=>{
  const {beforeVideoMessage,afterVideoReply}=await import('../../shared/videoConversation');
  assert.match(beforeVideoMessage('The police are looking for me.') ?? '', /danger/);
  assert.match(beforeVideoMessage('He ran into traffic. We’ve been looking for him and he’s still missing.') ?? '', /search in progress/);
  assert.match(beforeVideoMessage('We found him safe!') ?? '', /relief/);
  assert.equal(beforeVideoMessage('I am looking for a restaurant.'),undefined);
  assert.equal(afterVideoReply('No kidding! That is amazing.'),undefined);
  assert.match(afterVideoReply('He got a promotion.', 'amused') ?? '', /serious/);
});

test('humor stays in this telling and yields to recalls or genuine worry',async()=>{
  const {beforeVideoMessage}=await import('../../shared/videoConversation');
  const joke=beforeVideoMessage('Everyone burst out laughing. My cat fired my boss!');
  assert.match(joke??'',/this telling/i);
  assert.doesNotMatch(joke??'',/cat|boss/i);
  assert.match(beforeVideoMessage('Hahaha. Actually she ran into traffic!')??'',/danger/i);
  assert.match(beforeVideoMessage('Haha, retell the story for me.')??'',/recap/i);
});
