import type {RequestHandler,Response} from 'express';
import {creditsEnabled} from './studioBilling';
import {unitQuote} from './toolPricing';
import type {Category} from '../shared/studioPlans';
import {reserveGenerationCredits,finalizeGenerationCredits} from './creditBilling';
import {bypassesInternalCredits} from './auth';

// Only for endpoints that finish synchronously with a JSON response.
// Issuing a connection token or queuing an asynchronous clone isn't usage.
export function meteredJson(unit:string,category:Category,handler:(req:any,res:Response)=>Promise<any>,
  ledger={reserve:reserveGenerationCredits,finish:finalizeGenerationCredits}):RequestHandler {
  return async(req:any,res,next)=>{
    try{
      if(!creditsEnabled() || bypassesInternalCredits(req.user.email))return await handler(req,res);
      const quote=unitQuote(unit,category);
      if(!quote)return res.status(503).json({error:'Pricing for this tool is not configured.'});
      const reservation=await ledger.reserve({userId:req.user.id,email:req.user.email,quote}).catch(()=>null);
      if(!reservation)return res.status(402).json({error:`Could not reserve ${quote.credits} credits. Check your balance and running jobs.`});
      let completed=false,sent=false,body:any;
      const original=res.json;
      res.json=(data:any)=>{sent=true;body=data;return res;};
      try{
        await handler(req,res);
        completed=true;
      }finally{
        res.json=original;
        const ok=completed && sent && res.statusCode!==202 && body?.success!==false && res.statusCode>=200 && res.statusCode<300 && !!body && !body.error && !res.locals.unbillable;
        await ledger.finish(reservation,{ok});
      }
      if(!sent)throw new Error('Missing generation response');
      return res.json(body);
    }catch(error){next(error);}
  };
}
