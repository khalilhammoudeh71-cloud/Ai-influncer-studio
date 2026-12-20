// Drizzle wraps the database error. Never return SQL or parameter values.
export function reservationFailure(error:unknown){
  for(let i=0;i<4 && error instanceof Error;i++,error=(error as Error & {cause?:unknown}).cause){
    if(/^Insufficient credits\b/.test(error.message))return {status:402,error:'Insufficient credits.'};
    if(/^Generation limit reached\b/.test(error.message))return {status:429,error:'Wait for a running job to finish.'};
    if(error.message==='Payment reversal requires review')return {status:403,error:'Your payment needs review.'};
  }
  return {status:503,error:'Credit service unavailable. Try again later.'};
}
