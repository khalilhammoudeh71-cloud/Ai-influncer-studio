import { reactions } from '../shared/avatarReaction';
import { changeReaction, directions, reactionTicket } from './avatarReaction';
import test from 'node:test';
import assert from 'node:assert/strict';
import { TokenVerifier } from 'livekit-server-sdk';
import { avatarConfig, validAvatarFrame, startAvatar } from './liveCallAvatar';

const env = {
  LEMONSLICE_API_KEY: 'api-key-test',
  LIVEKIT_URL: 'wss://room.invalid',
  LIVEKIT_API_KEY: 'test-key',
  LIVEKIT_API_SECRET: 'an-example-only-secret-of-at-least-32-bytes',
  CALL_AVATAR_USER_IDS: 'test-1,test-2',
  LEMONSLICE_MODEL: 'cwm-1',
};
const frame = { image: '/9j/' + Buffer.alloc(100).toString('base64'), aspect: '2x3' };

test('each turn varies posture while retaining emotion, photo framing and hands at rest', async () => {
  const config = avatarConfig('test-1', { ...env, LEMONSLICE_MODEL: 'pro' })!;
  const ticket = reactionTicket(config, 'session-id');
  const events: Record<string,string>[] = [];
  const request: typeof fetch = async (_, opts) => {
    events.push(JSON.parse(String(opts?.body)));
    return new Response(null, { status: 204 });
  };
  for (const pose of [-1, 3, 0.5, '1', null, ['touch_hair'], {}]) {
    assert.equal(await changeReaction(config, { reaction:'warm', pose, reactionTicket:ticket }, request), 400);
  }
  assert.equal(events.length, 0);
  for (const reaction of ['attentive','conversational','neutral','amused','playful','warm','curious','concerned','sad'] as const) {
    const idle = new Set<string>(), speaking = new Set<string>();
    for (const pose of [0,1,2]) {
      events.length = 0;
      assert.equal(await changeReaction(config, { reaction, pose, reactionTicket:ticket }, request), 204);
      assert.equal(events.length, 2);
      for (const e of events) {
        const prompt = e.idle_prompt || e.agent_prompt;
        assert.ok(prompt.length < 250);
        assert.match(prompt, /Hands resting low.*original outfit, camera distance and framing/);
        assert.doesNotMatch(prompt, /hair|tuck|ears?\b/i);
        if (reaction === 'sad' || reaction === 'concerned') assert.match(prompt, /unsmiling/);
        if (reaction === 'conversational' && e.agent_prompt) assert.match(prompt, /shoulder/);
        (e.idle_prompt ? idle : speaking).add(prompt);
      }
    }
    assert.equal(idle.size, 3);
    assert.equal(speaking.size, 3);
  }
  const cwm = avatarConfig('test-1',env)!;
  events.length = 0;
  for (const pose of [0,1,2]) {
    await changeReaction(cwm, { reaction:'attentive', pose, reactionTicket:ticket, action:'touch_hair' }, request);
  }
  assert.deepEqual(events.map(e => e.action), ['listen','lean_slow','move_subtle']);
});

test('long replies change visible posture in close portraits while keeping the original framing',()=>{
  for (const cue of ['conversational','curious','sad','concerned','serious','warm'] as const) {
    const spoken=new Set<string>();
    for (const pose of [0,1,2]) {
      const {agent_prompt,agent_idle_prompt}=directions(cue,pose);
      assert.match(agent_prompt,/shoulder|upper body|torso|leans? |shifts? weight/i,cue+' '+pose);
      assert.doesNotMatch(agent_prompt,/still posture|posture still|hair|ear\b|zoom/i);
      assert.ok(Math.max(agent_idle_prompt.length,agent_prompt.length)<250);
      if (['sad','concerned','serious'].includes(cue)){
        assert.match(agent_prompt,/unsmiling/);
        assert.match(agent_idle_prompt,/unsmiling/);
      }
      spoken.add(agent_prompt);
    }
    assert.equal(spoken.size,3);
  }
});

test('chargeable video sessions need server credentials and an enabled account', () => {
  assert.ok(avatarConfig('test-1', env));
  assert.equal(avatarConfig('test-3', env), undefined);
  assert.equal(avatarConfig('test-1', { ...env, LIVEKIT_API_SECRET: '' }), undefined);
  assert.equal(avatarConfig('test-1', { ...env, LIVEKIT_URL: 'ws://untrusted' }), undefined);
  assert.ok(validAvatarFrame(frame));
  assert.ok(!validAvatarFrame({ ...frame, image: 'https://example.org/a.jpg' }));
  assert.ok(!validAvatarFrame({ ...frame, aspect: 'zoom' }));
});
test('live video disables reframing and issues separate room grants without returning publish credentials', async () => {
  const config = avatarConfig('test-2', env)!;
  const verifier = new TokenVerifier(config.apiKey, config.secret);
  let request: any;
  const run = () =>
    startAvatar(config, frame, async (url, opts) => {
      assert.equal(url, 'https://lemonslice.com/api/liveai/sessions');
      request = JSON.parse(String(opts?.body));
      return Response.json({ websocket_address: 'wss://test.invalid', session_id: 'session-id' });
    });
  const result = await run();
  assert.equal(request.livekit_properties.simulcast, true);
  assert.equal(request.edit_image, false);
  for (const prompt of [request.agent_prompt, request.agent_idle_prompt]) {
    assert.match(prompt, /original outfit, camera distance and framing/);
  }
  assert.match(request.agent_idle_prompt, /smile fade completely/);
  assert.equal(request.action_engine, 'natural');
  assert.equal(request.agent_image_base64, frame.image);
  assert.equal(request.audio_sample_rate, 16000);
  assert.equal(request.aspect_ratio, '2x3');
  const a = await verifier.verify(request.livekit_properties.livekit_token);
  const b = await verifier.verify(result.token);
  // The first participant creates the room. Both join orders must use the same clock.
  assert.equal(a.roomConfig?.syncStreams, true);
  assert.equal(b.roomConfig?.syncStreams, true);
  assert.equal(a.sub, 'performer');
  assert.equal(a.video?.canPublish, true);
  assert.equal(a.video?.canSubscribe, false);
  assert.equal(a.video?.room, b.video?.room);
  assert.equal(b.video?.canPublish, false);
  assert.equal(b.video?.canPublishData, false);
  assert.equal(b.video?.canSubscribe, true);
  assert.deepEqual(Object.keys(result).sort(), ['reactionTicket', 'socket', 'token', 'url']);
  assert.notEqual((await verifier.verify((await run()).token)).video?.room, b.video?.room);
});
test('failed provider sessions expose no API keys or raw errors', async () => {
  await assert.rejects(
    startAvatar(
      avatarConfig('test-1', env)!,
      frame,
      async () => new Response(env.LEMONSLICE_API_KEY, { status: 403 }),
    ),
    /^Error: Session unavailable$/,
  );
});

test('control tickets are short lived, signed and locked to the same account and session', async () => {
  const config = avatarConfig('test-1', { ...env, LEMONSLICE_MODEL: 'pro' })!;
  const ticket = reactionTicket(config, 'session-id')!;
  const calls: Record<string,string>[] = [];
  const request: typeof fetch = async (url, options) => {
    assert.equal(url, 'https://lemonslice.com/api/liveai/sessions/session-id/control');
    assert.equal(options?.redirect, 'error');
    calls.push(JSON.parse(String(options?.body)));
    return new Response(null,{status:204});
  };
  const body = {reactionTicket:ticket, reaction:'sad', text:'private transcript'};
  assert.equal(await changeReaction(avatarConfig('test-2',env)!, body, request),403);
  assert.equal(await changeReaction(config,{...body,reactionTicket:ticket+'x'},request),403);
  assert.equal(await changeReaction(config,{...body,reactionTicket:reactionTicket(config,'session-id',0)},request),403);
  assert.equal(await changeReaction(config,{...body,reaction:'__proto__'},request),400);
  assert.equal(reactionTicket(config,'../unsafe'),undefined);
  assert.equal(calls.length, 0);
  assert.equal(await changeReaction(config,body,request),204);
  assert.deepEqual(calls.map(c=>c.event).sort(),['update-agent-prompt','update-idle-prompt']);
  for(const call of calls) {
    assert.match(call.idle_prompt || call.agent_prompt, /original outfit, camera distance and framing/);
    assert.match(call.idle_prompt || call.agent_prompt, /unsmiling/);
    assert.doesNotMatch(JSON.stringify(call), /private transcript/);
  }
  assert.equal(await changeReaction(config,body,async()=>{throw Error('outage')}),503);
});

test('let the upper body move while speaking and rest on listening, without prompting a repetitive gesture',()=>{
  for (const pose of [0,1,2]) {
    const ordinary = directions('conversational',pose);
    assert.match(ordinary.agent_prompt,/gesture|gesticulat/i);
    assert.doesNotMatch(ordinary.agent_idle_prompt,/gesture|gesticulat/i);
    for (const cue of ['concerned','sad','serious'] as const) {
      assert.doesNotMatch(directions(cue,pose).agent_prompt,/gesticulat|playful|bounce/i);
    }
  }
  assert.match(directions('relieved').agent_prompt,/leans back/i);
});

test('no persistent speaking, listening or reset direction holds a hand near the head', () => {
  for (const cue of reactions) {
    for (const prompt of Object.values(directions(cue))) {
      assert.doesNotMatch(prompt, /\b(?:hair|tuck|ear|ears)\b/i);
      assert.match(prompt, /hands (?:resting )?low/i);
      assert.match(prompt, /original outfit, camera distance and framing/);
    }
  }
});

test('alarming news changes both prompts from a startled look to attentive concern', async () => {
  const config = avatarConfig('test-1',{...env,LEMONSLICE_MODEL:''})!;
  const events: Record<string,string>[] = [];
  const status = await changeReaction(config, {
    reaction: 'alarmed', reactionTicket: reactionTicket(config,'session-1'),
  }, async (_, options) => {
    events.push(JSON.parse(String(options?.body)));
    return new Response(null, {status:204});
  });
  assert.equal(status,204);
  assert.equal(events.length,2);
  const idle = events.find(e => e.idle_prompt)!.idle_prompt;
  const speaking = events.find(e => e.agent_prompt)!.agent_prompt;
  assert.match(idle, /eyes widen/i);
  for (const prompt of [idle,speaking]) {
    assert.match(prompt,/unsmiling/i);
    assert.match(prompt,/concern/i);
  }
});

test('new clients negotiate 24 kHz before sending any PCM', async () => {
  const next = { ...frame, audioSampleRate: 24000 as const };
  assert.equal(validAvatarFrame(next), true);
  assert.equal(validAvatarFrame({ ...frame, audioSampleRate: 48000 }), false);
  const result = await startAvatar(avatarConfig('test-1',env)!, next, async (_,opts) => {
    assert.equal(JSON.parse(String(opts?.body)).audio_sample_rate,24000);
    return Response.json({websocket_address:'wss://test.invalid'});
  });
  assert.equal(result.audioSampleRate,24000);
});

test('each emotion has distinct silent and speaking directions with space for posture changes', () => {
  const listening = new Set<string>(), speaking = new Set<string>();
  for (const cue of reactions) {
    const {agent_prompt,agent_idle_prompt}=directions(cue);
    assert.ok(agent_idle_prompt.startsWith('Listening silently.'));
    assert.doesNotMatch(agent_idle_prompt,/chuckle|speaking/i);
    assert.ok(Math.max(agent_prompt.length,agent_idle_prompt.length)<250);
    listening.add(agent_idle_prompt);
    speaking.add(agent_prompt);
  }
  assert.equal(listening.size,reactions.length);
  assert.equal(speaking.size,reactions.length);
  assert.match(directions('amused').agent_prompt,/shoulders and upper body/);
  assert.match(directions('sad').agent_idle_prompt,/shoulders sinking/);
});

test('CWM renders one allowed body action per cue and receives neither prompts nor arbitrary actions', async () => {
  for (const model of ['cwm-1','cwm-1-lite']) {
    const config=avatarConfig('test-1',{...env,LEMONSLICE_MODEL:model})!;
    const ticket=reactionTicket(config,'session-id');
    const events:unknown[]=[];
    for (const reaction of ['amused','alarmed','sad','neutral']) {
      const result=await changeReaction(config,{reaction,reactionTicket:ticket,action:'touch_hair'},async (_,opts)=>{
        events.push(JSON.parse(String(opts?.body)));
        return new Response(null,{status:204});
      });
      assert.equal(result,204);
    }
    assert.deepEqual(events,['laugh','lean_strong','glance_down','clear_action'].map(action=>({event:'action',action})));
  }
});

test('new real-time relays ask for a short jitter buffer on the paired stream only',async()=>{
  const buffers: unknown[]=[];
  assert.equal(validAvatarFrame({...frame, fastRelay:'yes'}),false);
  for(const input of [frame,{...frame,audioSampleRate:24000 as const},
      {...frame,audioSampleRate:24000 as const,fastRelay:true},{...frame,fastRelay:true}]){
    await startAvatar(avatarConfig('test-2',env)!,input,async (_,opts)=>{
      buffers.push(JSON.parse(String(opts?.body)).audio_buffer_size);
      return Response.json({websocket_address:'wss://test.invalid'});
    });
  }
  assert.deepEqual(buffers,[undefined,0.06,0.02,undefined]);
});

test('a speech onset uses an attentive posture without requesting a smile or moving hands up', async()=>{
  for (const model of ['pro','cwm-1']){
    const config=avatarConfig('test-1',{...env,LEMONSLICE_MODEL:model})!;
    const events:Record<string,string>[]=[];
    const status=await changeReaction(config,{reaction:'attentive',reactionTicket:reactionTicket(config,'session-id')},async(_,opts)=>{
      events.push(JSON.parse(String(opts?.body)));
      return new Response(null,{status:204});
    });
    assert.equal(status,204);
    if(model==='cwm-1')assert.deepEqual(events,[{event:'action',action:'listen'}]);
    else {
      const idle=events.find(e=>e.idle_prompt)!.idle_prompt;
      assert.match(idle,/leans? (?:slightly )?forward/i);
      assert.match(idle,/hands resting low/i);
      assert.doesNotMatch(idle,/hair|grin/i);
    }
  }
});

test('returning to strong emotions can change posture while preserving original framing',()=>{
  for (const cue of ['relieved','alarmed','excited','surprised','skeptical','shy'] as const) {
    const poses = [0,1,2].map(i=>directions(cue,i));
    assert.equal(new Set(poses.map(p=>p.agent_prompt)).size,3,cue);
    assert.equal(new Set(poses.map(p=>p.agent_idle_prompt)).size,3,cue);
    for(const pair of poses) {
      for(const text of Object.values(pair)) {
        assert.ok(text.length<250);
        assert.match(text,/framing/);
        assert.doesNotMatch(text,/hair|tuck|zoom/i);
      }
      assert.match(pair.agent_prompt,/lean|shoulder|torso|weight/i);
      if(cue==='alarmed') assert.match(pair.agent_prompt,/unsmiling/i);
    }
  }
});

test('short portrait replies include distinct upper body movement in both directions without hand cues',()=>{
  for(const cue of ['conversational','warm','concerned','curious','serious','sad'] as const){
    const prompts=[0,1,2].map(i=>directions(cue,i).agent_prompt);
    for(const side of ['left','right'])assert.ok(prompts.some(p=>p.includes(side+' shoulder')),cue+' '+side);
    for(const p of prompts)assert.doesNotMatch(p,/hand gesture|hair|lift[^.]*hand|gesture (?:below|low)/i);
  }
});

test('only a speaking accent can cue a single low forearm motion, never in a listening or serious prompt',async()=>{
  const config=avatarConfig('test-1',{...env,LEMONSLICE_MODEL:'pro'})!;
  for(const reaction of ['conversational','curious','warm','sad','alarmed','concerned','attentive','neutral'] as const){
    const events:Record<string,string>[]=[];
    const result=await changeReaction(config,{reaction,pose:1,gesture:true,reactionTicket:reactionTicket(config,'session-id')},async(_,opts)=>{
      events.push(JSON.parse(String(opts?.body)));
      return new Response(null,{status:204});
    });
    assert.equal(result,204);
    const spoken=events.find(e=>e.agent_prompt)!.agent_prompt;
    const listening=events.find(e=>e.idle_prompt)!.idle_prompt;
    assert.equal(listening,directions(reaction,1).agent_idle_prompt);
    assert.doesNotMatch(listening,/forearm|palm/i);
    assert.ok(spoken.length<250);
    if(['conversational','curious','warm'].includes(reaction)){
      assert.match(spoken,/forearm|palm/i);
      assert.match(spoken,/once|single/i);
      assert.match(spoken,/shoulder|torso/i);
      assert.match(spoken,/original outfit, camera distance and framing/);
      assert.doesNotMatch(spoken,/hair|tuck|ear\b|zoom/i);
    }else assert.equal(spoken,directions(reaction,1).agent_prompt);
  }
});

test('close portraits direct emphasis through the upper body and keep hands down',async()=>{
  for(const cue of ['warm','curious','conversational'] as const){
    const moves=new Set<string>();
    for(const p of [0,1,2]){
      const tight=directions(cue,p,true,true);
      assert.match(tight.agent_prompt,/shoulder/i);
      assert.match(tight.agent_prompt,/Hands resting low/);
      assert.doesNotMatch(tight.agent_prompt,/waist|palm|forearm|hair|zoom/i);
      assert.equal(tight.agent_idle_prompt,directions(cue,p).agent_idle_prompt);
      assert.ok(tight.agent_prompt.length<250);
      moves.add(tight.agent_prompt);
    }
    assert.equal(moves.size,3);
  }
});

test('close-up CWM emphasis varies upper-body actions, without introducing hand actions',async()=>{
  const config=avatarConfig('test-1',{...env,LEMONSLICE_MODEL:'cwm-1'})!;
  const events:unknown[]=[];
  for(const pose of [0,1,2]){
    assert.equal(await changeReaction(config,{reactionTicket:reactionTicket(config,'portrait-1'),
      reaction:'conversational',pose,closeUp:true,gesture:true},async (_,opts)=>{
      events.push(JSON.parse(String(opts?.body)).action);
      return new Response(null,{status:204});
    }),204);
  }
  assert.deepEqual(events,['lean_slow','move_more','lean_long']);
});

test('viewer can join while the renderer starts, with only the subscribe token for that same room',async()=>{
  const config=avatarConfig('test-1',env)!;
  let viewer:{url:string;token:string}|undefined;
  let publisher='';
  const result=await startAvatar(config,frame,async(_,options)=>{
    assert.ok(viewer);
    publisher=JSON.parse(String(options?.body)).livekit_properties.livekit_token;
    return Response.json({websocket_address:'wss://socket.invalid'});
  },grant=>{viewer=grant;});
  assert.deepEqual(viewer,{url:result.url,token:result.token});
  const verifier=new TokenVerifier(env.LIVEKIT_API_KEY,env.LIVEKIT_API_SECRET);
  const [a,b]=await Promise.all([verifier.verify(result.token),verifier.verify(publisher)]);
  assert.equal(a.video?.room,b.video?.room);
  assert.equal(a.video?.canPublish,false);
  assert.equal(a.video?.canPublishData,false);
  assert.equal(a.video?.canSubscribe,true);
  assert.equal(b.video?.canSubscribe,false);
});

test('close portraits get visible upper-body directions even on short answers and while listening',()=>{
  for(const cue of ['conversational','warm','curious','attentive'] as const){
    const variants=new Set<string>();
    for (const pose of [0,1,2]) {
      const pair=directions(cue,pose,false,true);
      const prompt=cue==='attentive'?pair.agent_idle_prompt:pair.agent_prompt;
      assert.match(prompt,/shoulder|upper body/i);
      assert.doesNotMatch(prompt,/hip|waist|palm|forearm|hair|zoom/i);
      assert.match(prompt,/Hands resting low/);
      assert.ok(prompt.length<250);
      variants.add(prompt);
    }
    assert.equal(variants.size,3);
  }
});
