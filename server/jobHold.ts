import type {GenerationReservation} from './creditBilling';
export type Hold=GenerationReservation|undefined;
export type ReserveJob=(id:string,engine:string)=>Promise<Hold>;
export type FinishJob=(hold:Hold,result:{ok:boolean})=>Promise<void>;

// A competing submission can win the claim after the balance check.
// Only the winning reservation may travel with the provider job.
export async function claimPaidJob(job:{id:string;engine:string;hold?:Hold},claim:()=>Promise<boolean>,finish:FinishJob,reserve?:ReserveJob){
  const hold=await reserve?.(job.id,job.engine);
  if(hold)job.hold=hold;
  let won=false;
  try{
    won=await claim();
    return won;
  }finally{
    if(hold&&!won)await finish(hold,{ok:false});
  }
}
