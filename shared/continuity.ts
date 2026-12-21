import {editLimit,editPlan} from './videoEditPlan';
export type Section={start:number;end:number;fix?:string};
export type Piece=Section & {duration:number;overlap:number;scene:boolean};
export function planSections(model:string,sections:Section[],enhanced:boolean,motion:number[]=[]){
  const limit=editLimit(model);
  return sections.flatMap(({start,end,fix})=>{
    const length=end-start;
    editPlan(model,length,start);
    const overlap=enhanced&&length>limit?.4:0;
    const count=Math.ceil((length-overlap-.00001)/(limit-overlap));
    const pieces:Piece[]=[];
    let left=start;
    for(let i=1;i<=count;i++){
      const rest=count-i;
      const ideal=start+(length-overlap)*i/count+overlap;
      const maxPaid=Math.ceil((length-overlap)/count+overlap-.00001);
      const lo=Math.max(ideal-.85,end-rest*(maxPaid-overlap),left+1);
      const hi=Math.min(ideal+.85,left+maxPaid);
      let right=rest?ideal:end,score=Infinity,scene=false;
      if(rest)for(let j=Math.ceil(lo*10);j<=Math.floor(hi*10)&&j<motion.length;j++){
        const cut=motion[j]>.24;
        const cost=(cut?-1:motion[j])+Math.abs(j/10-ideal)*.025;
        if(cost<score){score=cost;right=j/10;scene=cut}
      }
      right=Math.min(right,left+limit);
      pieces.push({start:left,end:right,fix,scene,overlap:i===1?0:overlap,
        duration:editPlan(model,right-left)[0].duration});
      left=right-overlap;
    }
    return pieces;
  });
}
