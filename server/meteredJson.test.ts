import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {meteredJson} from './meteredJson';

test('customer route settles only successful responses and blocks missing rates and budget',async()=>{
  const previous=process.env.STUDIO_CREDITS_V2,prices=process.env.STUDIO_UNIT_COSTS_USD;
  process.env.STUDIO_CREDITS_V2='true';
  process.env.STUDIO_UNIT_COSTS_USD='{}';
  const app=express();
  let runs=0,denied=false;
  const log:boolean[]=[];
  app.use((req:any,_res,next)=>{req.user={id:'fixture',email:'test@example.invalid'};next();});
  app.post('/:action',meteredJson('fixture','analysis',async(req,res)=>{
    runs++;
    if(req.params.action==='fallback')res.locals.unbillable=true;
    if(req.params.action==='queued')return res.status(202).json({pending:true});
    if(req.params.action==='error')return res.status(502).json({error:'failed'});
    res.json({ok:true});
    if(req.params.action==='throw')throw Error('provider');
  },{
    reserve:async input=>{
      assert.equal(input.userId,'fixture');
      if(denied)throw Error('Insufficient credits');
      return {id:'r',reservedCredits:1,persisted:true};
    },
    finish:async(_,result)=>{log.push(result.ok);}
  }));
  app.use((_:Error,_req:express.Request,res:express.Response,_next:express.NextFunction)=>{res.sendStatus(500);});
  const server=app.listen(0,'127.0.0.1');
  try{
    await new Promise(resolve=>server.once('listening',resolve));
    const call=async(name:string)=>{
      const res=await fetch('http://127.0.0.1:'+(server.address() as any).port+'/'+name,{method:'POST'});
      await res.text();
      return res.status;
    };
    assert.equal(await call('missing'),503);
    process.env.STUDIO_UNIT_COSTS_USD='{"fixture":0.02}';
    denied=true;
    assert.equal(await call('denied'),402);
    assert.equal(runs,0);
    denied=false;
    for(const [key,expected] of Object.entries({success:200,queued:202,error:502,throw:500,fallback:200})){
      assert.equal(await call(key),expected);
    }
    assert.deepEqual(log,[true,false,false,false,false]);
  }finally{
    server.close();
    if(previous===undefined)delete process.env.STUDIO_CREDITS_V2;else process.env.STUDIO_CREDITS_V2=previous;
    if(prices===undefined)delete process.env.STUDIO_UNIT_COSTS_USD;else process.env.STUDIO_UNIT_COSTS_USD=prices;
  }
});
