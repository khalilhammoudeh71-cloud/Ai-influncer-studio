import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import express from 'express';
import { reactionTicket } from './avatarReaction';

test('reaction updates verify each caller and session without waiting for the credit profile', async t => {
  const config = { user:'owner', secret:'test-secret', key:'test-key' };
  const env = {
    SUPABASE_URL:'https://studio.invalid', SUPABASE_ANON_KEY:'fixture',
    DATABASE_URL:'postgres://fixture:fixture@localhost:1/fixture',
    LEMONSLICE_API_KEY:config.key, LIVEKIT_API_SECRET:config.secret, LIVEKIT_API_KEY:'test-id',
    LIVEKIT_URL:'wss://room.invalid', CALL_AVATAR_USER_IDS:'owner,other', LEMONSLICE_MODEL:'pro',
  };
  for (const [name,value] of Object.entries(env)) {
    const before = process.env[name];
    process.env[name] = value;
    t.after(()=> { if (before===undefined) delete process.env[name]; else process.env[name]=before; });
  }
  const {supabaseAdmin}=await import('./auth');
  const {db}=await import('./db');
  const {createNativeVoiceRouter}=await import('./nativeVoice');
  const checked:string[]=[], events:string[]=[];
  let profiles=0;
  t.mock.method(db,'select',()=> {
    profiles++;
    return {from:()=>({where:async()=>[{id:'owner'}]})};
  });
  t.mock.method(supabaseAdmin!.auth,'getUser',async (token:string)=>{
    checked.push(token);
    return {data:{user:{id:token,email_confirmed_at:token==='pending'?null:'confirmed'}}};
  });
  const localFetch=globalThis.fetch;
  let sessionCalls=0;
  let start: (()=>Promise<Response>)|undefined;
  t.mock.method(globalThis,'fetch',async (url:string,opts:RequestInit)=>{
    if(url==='https://lemonslice.com/api/liveai/sessions' && start) {
      sessionCalls++;
      return start();
    }
    assert.equal(url,'https://lemonslice.com/api/liveai/sessions/session-id/control');
    events.push(JSON.parse(String(opts.body)).event);
    return new Response(null,{status:204});
  });
  const app=express();
  app.use(express.json(),createNativeVoiceRouter({
    readPersonas: async()=>[], assertVoiceAccess: async()=>{}, agentChat: async()=>{},
  }));
  const server=app.listen(0,'127.0.0.1');
  t.after(()=>{server.close()});
  await once(server,'listening');
  const addr=server.address();
  assert.ok(addr && typeof addr==='object');
  const send=async (token:string,ticket=reactionTicket(config,'session-id'))=>{
    const response=await localFetch('http://127.0.0.1:'+addr.port+'/avatar/reaction',{
      method:'POST', headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
      body:JSON.stringify({reaction:'concerned',reactionTicket:ticket}),
    });
    await response.text();
    return response.status;
  };
  assert.equal(await send(''),401);
  assert.equal(await send('pending'),403);
  assert.equal(await send('other'),403);
  assert.equal(await send('owner','not-a-ticket'),403);
  assert.deepEqual(events,[]);
  assert.equal(await send('owner'),204);
  assert.deepEqual(checked,['pending','other','owner','owner']);
  assert.deepEqual(events.sort(),['update-agent-prompt','update-idle-prompt']);
  assert.equal(profiles,0);
  const options=await localFetch('http://127.0.0.1:'+addr.port+'/avatar/options',{headers:{Authorization:'Bearer owner'}});
  assert.equal(options.status,200);
  assert.deepEqual(await options.json(),{enabled:true,livekitUrl:'wss://room.invalid'});
  assert.equal(profiles,1);
  const denied = await localFetch('http://127.0.0.1:'+addr.port+'/avatar/options',{headers:{Authorization:'Bearer excluded'}});
  assert.deepEqual(await denied.json(),{enabled:false});
  assert.equal(events.length,2);

  const session=(token:string,stream=true)=>localFetch('http://127.0.0.1:'+addr.port+'/avatar/session',{
    method:'POST', headers:{'Content-Type':'application/json',Authorization:'Bearer '+token,
      Accept:stream?'application/x-ndjson':'application/json'},
    body:JSON.stringify({image:'/9j/'+Buffer.alloc(100).toString('base64'),aspect:'2x3'}),
  });
  let release!:(value:Response)=>void;
  const held=new Promise<Response>(resolve=>{release=resolve;});
  start=()=>held;
  assert.equal((await session('excluded')).status,403);
  assert.equal(sessionCalls,0);
  const {readAvatarSession}=await import('../src/components/call-avatar/avatarSession');
  const open=async()=>{
    const res=await session('owner');
    assert.match(res.headers.get('Cache-Control')??'',/no-store/);
    return readAvatarSession(res,(url,token)=>{
      assert.equal(url,env.LIVEKIT_URL);
      assert.ok(token);
      release(Response.json({websocket_address:'wss://socket.invalid',session_id:'fixture'}));
    });
  };
  const deadline=setTimeout(()=>release(new Response(null,{status:504})),2000);
  try {
    assert.equal((await open()).socket,'wss://socket.invalid');
  } finally { clearTimeout(deadline); }
  assert.equal(sessionCalls,1);
  start=async()=>new Response(null,{status:503});
  await assert.rejects(open(),/Missing video session/);
  assert.equal((await session('owner',false)).status,503);
  assert.equal(sessionCalls,3);
});
