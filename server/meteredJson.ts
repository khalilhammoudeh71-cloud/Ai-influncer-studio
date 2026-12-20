import {reservationFailure} from './reservationFailure';
import {waveVoiceQuote} from './waveQuote';
import type {RequestHandler,Response} from 'express';
import {creditsEnabled} from './studioBilling';
import {requestQuote} from './toolPricing';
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
      const quote=unit==='voice-clone'&&process.env.STUDIO_PRICE_PROFILE==='pilot-v1'
        ?typeof req.body?.text==='string'&&req.body.text.trim()&&req.body.text.length<=5000
          ?await waveVoiceQuote('speech','wavespeed:omnivoice',req.body.text,process.env.WAVESPEED_API_KEY||'').catch(()=>undefined)
          :undefined
        :requestQuote(unit,category,req.body);
      if(!quote)return res.status(503).json({error:unit==='transcribe'&&process.env.STUDIO_PRICE_PROFILE==='pilot-v1'
        ?'Use a 16 kHz mono PCM WAV recording of up to one minute.'
        :'This tool or model is unavailable on credit plans.'});
      let reservation;
      try{
        reservation=await ledger.reserve({userId:req.user.id,email:req.user.email,quote});
      }catch(error){
        const failure=reservationFailure(error);
        return res.status(failure.status).json({error:failure.error});
      }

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
