// Equal spans avoid a tiny final scene that falls below provider minimums.
export function editLimit(id:string){
  if(/aleph[-_.]?2\b/i.test(id))return 30;
  if(/seedance[-_.]?2|wan[-_.]?3/i.test(id))return 15;
  if(/kling/i.test(id))return 10;
  return 5;
}
export function editPlan(id:string,length:number,offset=0){
  if(!Number.isFinite(length)||length<.4999||length>30.001)
    throw Error('Choose an edit between 0.5 and 30 seconds.');
  const limit=editLimit(id);
  const count=Math.ceil((length-.00001)/limit);
  const min=/seedance/i.test(id)?4:/kling/i.test(id)?3:/wan[-_.]?3|aleph[-_.]?2/i.test(id)?2:1;
  const duration=Math.min(limit,Math.max(min,Math.ceil(length/count-.00001)));
  return Array.from({length:count},(_,i)=>({
    start:offset+length*i/count,end:offset+length*(i+1)/count,duration
  }));
}

export function editHint(id:string,seconds:number){
  if(!Number.isFinite(seconds)||!seconds)return 'Up to 30 seconds. Longer edits split automatically at the model limit.';
  if(seconds>30.05||seconds<.4999)return 'Choose an edit between 0.5 and 30 seconds.';
  const count=editPlan(id,Math.min(30,seconds)).length;
  return count===1?'One AI edit · Uses credits.':
    count+' AI edits · Each part uses credits. Keep this tab open while we join them with the original audio.';
}
