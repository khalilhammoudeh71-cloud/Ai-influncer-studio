// YuNet's five landmarks, decoded at the three feature-map scales.
type Output=Record<string,{data:Float32Array}>;
function detections(out:Output,size:number){
  const candidates:{score:number;points:number[][]}[]=[];
  for(const stride of [8,16,32]){
    const cls=out['cls_'+stride].data,obj=out['obj_'+stride].data,kps=out['kps_'+stride].data;
    const width=size/stride;
    for(let i=0;i<cls.length;i++){
      const score=Math.sqrt(Math.max(0,cls[i])*Math.max(0,obj[i]));
      if(score<.8)continue;
      const x=i%width,y=Math.floor(i/width);
      const points=Array.from({length:5},(_,k)=>[(x+kps[i*10+2*k])*stride,(y+kps[i*10+2*k+1])*stride]);
      candidates.push({score,points});
    }
  }
  candidates.sort((a,b)=>b.score-a.score);
  if(!candidates.length)throw Error('Face not detected.');
  return candidates;
}

export function groupLandmarks(out:Output,size:number,count:number){
  const faces:number[][][]=[];
  for(const {points} of detections(out,size)){
    const [x,y]=points[2];
    const eyes=Math.hypot(points[0][0]-points[1][0],points[0][1]-points[1][1]);
    if(faces.some(f=>Math.hypot(f[2][0]-x,f[2][1]-y)<eyes*.65))continue;
    if(eyes<22)throw Error('Group face too small.');
    faces.push(points);
  }
  if(faces.length!==count)throw Error('Unexpected face count.');
  return faces.sort((a,b)=>a[2][0]-b[2][0]);
}

export function landmarks(out:Output,size:number){
  const candidates=detections(out,size);
  const points=candidates[0].points;
  const distance=(a:number[],b:number[])=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  const eyes=distance(points[0],points[1]);
  if(eyes<6 || candidates.some(c=>distance(points[2],c.points[2])>eyes))throw Error('Unclear or multiple faces.');
  return points;
}

export function faceTransform(points:number[][]){
  const template=[[38.2946,51.6963],[73.5318,51.5014],[56.0252,71.7366],[41.5493,92.3655],[70.7299,92.2041]];
  const mean=(p:number[][],i:number)=>p.reduce((s,t)=>s+t[i],0)/p.length;
  const x=mean(points,0),y=mean(points,1),u=mean(template,0),v=mean(template,1);
  let a=0,b=0,d=0;
  points.forEach(([px,py],i)=>{
    const dx=px-x,dy=py-y,du=template[i][0]-u,dv=template[i][1]-v;
    a+=dx*du+dy*dv;
    b+=dx*dv-dy*du;
    d+=dx*dx+dy*dy;
  });
  if(!(d>0))throw Error('Invalid face landmarks.');
  a/=d;b/=d;
  return [a,b,-b,a,u-a*x+b*y,v-b*x-a*y] as const;
}
