import {reservationFailure} from './reservationFailure';
import type {RequestHandler,Response} from 'express';
import {creditsEnabled} from './studioBilling';
import {bypassesInternalCredits} from './auth';
import {unitQuote} from './toolPricing';
import {reserveGenerationCredits,finalizeGenerationCredits} from './creditBilling';

type Stream=(req:any,res:Response,delivered:()=>void)=>Promise<void>;
// Bill once at the first provider text written to the connection. A disconnect
// after that point must not refund an already delivered response.
export function studioTurn(stream:Stream,ledger={reserve:reserveGenerationCredits,finish:finalizeGenerationCredits}):RequestHandler{
  return async(req:any,res,next)=>{
    try{
      if(!creditsEnabled()||bypassesInternalCredits(req.user.email))return await stream(req,res,()=>{});
      const quote=unitQuote('studio-reply','call');
      if(!quote)return res.status(503).json({error:'Studio call pricing unavailable.'});
      let hold;
      try{
        hold=await ledger.reserve({userId:req.user.id,email:req.user.email,quote});
      }catch(error){
        const failure=reservationFailure(error);
        return res.status(failure.status).json({error:failure.error});
      }

      let settlement:Promise<void>|undefined;
      const delivered=()=>{
        if(settlement||res.destroyed||res.writableEnded)return;
        settlement=ledger.finish(hold,{ok:true});
        void settlement.catch(()=>{}); // awaited below, even when streaming throws
      };
      try{
        if(!res.destroyed)await stream(req,res,delivered);
      }finally{
        await (settlement??ledger.finish(hold,{ok:false}));
      }
    }catch(error){
      if(!res.headersSent)return next(error);
      if(!res.destroyed&&!res.writableEnded){
        res.end('data: '+JSON.stringify({error:'Voice reply interrupted. Try again.'})+'\n\n');
      }
    }
  };
}
