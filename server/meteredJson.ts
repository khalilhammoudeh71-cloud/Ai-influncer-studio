import type {RequestHandler,Response} from 'express';
import {creditsEnabled} from './studioBilling';
import {createGenerationQuote} from './creditPricing';
import {reserveGenerationCredits,finalizeGenerationCredits} from './creditBilling';
import {bypassesInternalCredits} from './auth';

// Only for endpoints that finish synchronously with a JSON response.
// Issuing a connection token or queuing an asynchronous clone isn't usage.
export function meteredJson(unit:string,category:'chat'|'clone'|'avatar'|'edit',handler:(req:any,res:Response)=>Promise<any>):RequestHandler {
  return async(req:any,res,next)=>{
    try{
      if(!creditsEnabled() || bypassesInternalCredits(req.user.email))return await handler(req,res);
      const costs=JSON.parse(process.env.STUDIO_UNIT_COSTS_USD||'{}');
      const cost=costs[unit];
      if(!Number.isFinite(cost)||cost<=0)return res.status(503).json({error:'Pricing for this tool is not configured.'});
      const quote=createGenerationQuote({kind:category==='chat'?'analysis':category==='clone'?'speech':category==='edit'?'image':'avatar',
        category,provider:'Studio',modelId:unit,providerCostUsd:cost,quoteSource:'configured-unit-estimate'});
      const reservation=await reserveGenerationCredits({userId:req.user.id,email:req.user.email,quote}).catch(()=>null);
      if(!reservation)return res.status(402).json({error:`Could not reserve ${quote.credits} credits. Check your balance and running jobs.`});
      let sent=false,body:any;
      const original=res.json;
      res.json=(data:any)=>{sent=true;body=data;return res;};
      try{
        await handler(req,res);
      }finally{
        res.json=original;
        const ok=sent && res.statusCode>=200 && res.statusCode<300 && !!body && !body.error && !res.locals.unbillable;
        await finalizeGenerationCredits(reservation,{ok});
      }
      if(!sent)throw new Error('Missing generation response');
      return res.json(body);
    }catch(error){next(error);}
  };
}
