import {bypassesInternalCredits} from './auth';
import {reserveGenerationCredits} from './creditBilling';
import {creditsEnabled} from './studioBilling';
import {unitQuote} from './toolPricing';
import {SelectedSpeechError} from './selectedSpeech';
import type {ReserveJob} from './jobHold';
import {db} from './db';
import {generationCosts as costs} from '../shared/schema';
import {and,eq,inArray,lt,sql} from 'drizzle-orm';

type Kind='preview'|'clone';
export function voiceReservation(user:{id:string;email?:string},kind:Kind):ReserveJob{
  return async(jobId,engine)=>{
    if(!creditsEnabled()||bypassesInternalCredits(user.email))return;
    const quote=unitQuote(kind+'-'+engine,kind==='clone'?'clone':'speech');
    if(!quote)throw new SelectedSpeechError('Pricing for this voice is not configured.',503);
    try{
      return await reserveGenerationCredits({userId:user.id,email:user.email,
        quote:{...quote,quoteSource:'queued-'+kind},metadata:{jobId}});
    }catch{throw new SelectedSpeechError('Could not reserve credits. Check your balance and running jobs.',402);}
  };
}

export async function recoverVoiceJobs(check:(kind:Kind,user:string,id:string)=>Promise<unknown>){
  if(!db||!creditsEnabled())return;
  const rows=await db.select({owner:costs.userId,meta:costs.requestMetadata,source:costs.quoteSource})
    .from(costs).where(and(eq(costs.status,'reserved'),inArray(costs.quoteSource,['queued-preview','queued-clone']),
      lt(costs.createdAt,new Date(Date.now()-60000)))).orderBy(sql`random()`).limit(4);
  const results=await Promise.allSettled(rows.map(async (row:{owner:string;source:string;meta:string})=>{
    const id=JSON.parse(row.meta).jobId;
    if(!/^[a-f0-9]{64}$/.test(id))throw Error('Invalid job metadata');
    await check(row.source==='queued-preview'?'preview':'clone',row.owner,id);
  }));
  if(results.some(r=>r.status==='rejected'))console.warn('Voice billing recovery pending. Review outstanding reservations.');
}
