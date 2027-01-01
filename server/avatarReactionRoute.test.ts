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
  t.mock.method(globalThis,'fetch',async (url:string,opts:RequestInit)=>{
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
});
