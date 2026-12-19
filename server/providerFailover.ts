// Only raise at the initial submission boundary, never on polling errors.
export class RouteUnavailable extends Error {
  constructor(){super('The selected model is temporarily unavailable.');}
}
export function checkSubmission(status:number,problem:any){
  if(problem?.id || problem?.taskid || problem?.task_id || problem?.jobId || problem?.data?.id || problem?.data?.length)return;
  const error=problem?.error || problem;
  const message=String(error?.message || problem?.message || '');
  if(/credit|quota|billing|payment|access|authoriz|permission|policy|safety|blocked|pending|timeout|accepted|queued/i.test(message))return;
  if((status===404 || status===400) && /^model (?:not found|unavailable)\.?$/i.test(message) ||
    status===429 && /^rate limit (?:reached|exceeded)\.?$/i.test(message) ||
    status===503 && /^(?:service )?temporarily unavailable\.?$/i.test(message))throw new RouteUnavailable();
}
export async function runProviderCandidates<T>(candidates:T[], run:(candidate:T)=>Promise<{status:number;payload:any}>) {
  let result: {status:number;payload:any} = {status:503,payload:{error:'No provider is available'}};
  for (const candidate of candidates) {
    result = await run(candidate);
    const {status,payload}=result;
    if(!payload || Object.keys(payload).some(k=>!['error','definitiveModelUnavailable'].includes(k)))return result;
    if(!(status===404 && payload.definitiveModelUnavailable===true ||
         status===503 && payload.error==='temporarily unavailable'))return result;
  }
  return result;
}
