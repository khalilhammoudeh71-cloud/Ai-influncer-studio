import type {GenerationQuote} from './creditPricing';
import type {GenerationReservation} from './creditBilling';

type Ledger = {
  reserve: (quote:GenerationQuote)=>Promise<GenerationReservation>;
  finish: (reservation:GenerationReservation,result:{ok:boolean})=>Promise<void>;
};

// Never turn a settlement error into a second, contradictory settlement.
export async function runMeteredOutput<T>(ledger:Ledger,quote:GenerationQuote,work:()=>Promise<T>,valid:(output:T)=>boolean){
  if(quote.quoteSource==='configured-fallback'||!Number.isFinite(quote.providerCostUsd)||quote.providerCostUsd<=0)
    throw Error('Pricing is unavailable for the selected model.');
  const reservation=await ledger.reserve(quote);
  let output:T;
  try{
    output=await work();
    if(!valid(output))throw Error('The provider returned no usable output.');
  }catch(error){
    await ledger.finish(reservation,{ok:false});
    throw error;
  }
  await ledger.finish(reservation,{ok:true});
  return output;
}
