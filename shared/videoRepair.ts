export type Finding={start:number,end:number,issue:string,fix:string};
export function findings(raw:unknown,duration:number):Finding[]{
  if(!Array.isArray(raw)||raw.length>8||!Number.isFinite(duration)||duration<.5||duration>30)throw Error('Invalid scan');
  return raw.map(({start,end,issue,fix})=>{
    if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||start>=duration||end<=start||end>duration+.05||
      typeof issue!=='string'||!issue.trim()||typeof fix!=='string'||!fix.trim())throw Error('Invalid finding');
    return {start,end:Math.min(duration,end),issue:issue.slice(0,180),fix:fix.slice(0,480)};
  }).sort((a,b)=>a.start-b.start);
}
export function ranges(items:Finding[],duration:number){
  const jobs:{start:number,end:number,fix:string}[]=[];
  for(const item of [...items].sort((a,b)=>a.start-b.start)){
    const start=Math.max(0,Math.min(duration-.5,item.start-.25));
    const end=Math.min(duration,Math.max(start+.5,item.end+.25));
    const last=jobs.at(-1);
    const fix='At '+item.start.toFixed(2)+'–'+item.end.toFixed(2)+'s: '+item.fix;
    if(last&&last.end>=start){
      last.end=Math.max(last.end,end);last.fix+=' '+fix;
    }else jobs.push({start,end,fix});
  }
  return jobs;
}
