import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {studioTurn} from './studioTurn';
import {waveVoiceQuote} from './waveQuote';
import {requestQuote,unitQuote} from './toolPricing';
import {pausedTools} from './launchPricing';

process.env.STUDIO_CREDITS_V2='true';
process.env.STUDIO_PRICE_PROFILE='pilot-v1';
delete process.env.STUDIO_UNIT_COSTS_USD;
delete process.env.STUDIO_MODEL_MARKUPS;
test('pilot costs and model matching, including explicit disable',()=>{
  assert.equal(unitQuote('studio-reply','call')?.credits,2);
  assert.equal(unitQuote('heygen-create-avatar','avatar')?.credits,198);
  assert.equal(requestQuote('generate-3d','image',{modelId:'wavespeed-3d:tripo3d/p2/text-to-3d'})?.credits,225);
  assert.equal(requestQuote('generate-3d','image',{modelId:'invented'}),undefined);
  for(const name of pausedTools)assert.equal(requestQuote(name,'image',{}),undefined);
  process.env.STUDIO_UNIT_COSTS_USD='{"studio-reply":null}';
  try{assert.equal(unitQuote('studio-reply','call'),undefined);}
  finally{delete process.env.STUDIO_UNIT_COSTS_USD;}
});
test('quote checks exact model, discounted price and currency without sending recordings',async()=>{
  const reply={currency:'USD',discounted_price:1.6,model_id:'minimax/voice-clone'};
  const send:typeof fetch=async(url,opts)=>{
    assert.equal(url,'https://api.wavespeed.ai/api/v3/model/price');
    assert.deepEqual(JSON.parse(String(opts?.body)),{model_id:'minimax/voice-clone',input:{text:'hello'}});
    return Response.json({data:reply});
  };
  const quote=()=>waveVoiceQuote('clone','minimax-clone','hello','fixture',send);
  assert.equal((await quote()).credits,320);
  reply.currency='EUR';await assert.rejects(quote());
  reply.currency='USD';reply.discounted_price=0;await assert.rejects(quote());
  reply.discounted_price=1;reply.model_id='wrong';await assert.rejects(quote());
});
test('both chat surfaces share one settlement per provider reply, including partial disconnects',async()=>{
  const app=express(),log:boolean[]=[];
  let denied=false,runs=0;
  app.use((req:any,_res,next)=>{req.user={id:'customer',email:'fixture@example.invalid'};next();});
  app.post('/:surface/:mode',studioTurn(async(req,res,delivered)=>{
    runs++;
    if(req.params.mode==='empty'){res.end();return;}
    if(req.params.mode==='interrupted'){res.flushHeaders();throw Error('interrupted');}
    if(req.params.mode==='fail')throw Error('offline');
    res.write('data: first\n\n');delivered();
    if(req.params.mode==='partial'){res.end();return;}
    res.write('data: next\n\n');delivered();res.end();
  },{
    reserve:async input=>{
      if(denied)throw Error('Insufficient credits');
      assert.equal(input.quote.credits,2);
      return {id:'fixture',reservedCredits:2,persisted:true};
    },
    finish:async(_,r)=>{log.push(r.ok);}
  }));
  app.use((_:Error,_req:express.Request,res:express.Response,_next:express.NextFunction)=>{res.sendStatus(500);});
  const server=app.listen(0,'127.0.0.1');
  try{
    await new Promise(resolve=>server.once('listening',resolve));
    const call=async(path:string)=>{
      const res=await fetch('http://127.0.0.1:'+(server.address() as any).port+path,{method:'POST'});
      const body=await res.text();
      if(path.endsWith('/interrupted'))assert.match(body,/Voice reply interrupted/);
      return res.status;
    };
    for(const surface of ['/persona','/agent']){
      assert.equal(await call(surface+'/reply'),200);
      assert.equal(await call(surface+'/empty'),200);
      assert.equal(await call(surface+'/fail'),500);
      assert.equal(await call(surface+'/partial'),200);
      assert.equal(await call(surface+'/interrupted'),200);
    }
    denied=true;assert.equal(await call('/persona/reply'),402);
    assert.equal(runs,10);
    assert.deepEqual(log,[true,false,false,true,false,true,false,false,true,false]);
  }finally{server.close();}
});

import {reservationFailure} from './reservationFailure';
test('wallet failures distinguish balance from outages without exposing SQL',()=>{
  assert.equal(reservationFailure(Object.assign(new Error('query'),{cause:new Error('Insufficient credits')})).status,402);
  assert.equal(reservationFailure(new Error('Generation limit reached.')).status,429);
  assert.equal(reservationFailure(new Error('Payment reversal requires review')).status,403);
  const failed=reservationFailure(new Error('private query'));
  assert.equal(failed.status,503);
  assert.doesNotMatch(failed.error,/private/);
});
