import {faceTransform} from './alignFace';
import {faceAnalyzer} from './localLikeness';

type Face={points:number[][];vector:Float32Array};
const similarity=(a:Face,b:Face)=>a.vector.reduce((sum,v,i)=>sum+v*b.vector[i],0);

// Require an unambiguous match in both directions, including when people
// change places. Never pick a donor solely by the order of the portraits.
export function matchGroup(scores:number[][]){
  return scores.map((row,i)=>{
    const best=Math.max(...row),j=row.indexOf(best);
    if(!Number.isFinite(best)||best<.52||best>=.90)return -1;
    if(row.some((v,k)=>k!==j&&best-v<.12))return -1;
    if(scores.some((other,k)=>k!==i&&best-other[j]<.12))return -1;
    return j;
  });
}

const matrix=(f:Face)=>new DOMMatrix([...faceTransform(f.points)]);
function aligned(source:Face,target:Face){
  const a=matrix(source),b=matrix(target);
  return source.points.every(([x,y],i)=>{
    const p=a.transformPoint({x,y});
    const q=b.transformPoint({x:target.points[i][0],y:target.points[i][1]});
    return Math.hypot(p.x-q.x,p.y-q.y)<6;
  });
}

function canvas(w:number,h:number){
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  return c.getContext('2d',{willReadFrequently:true})!;
}

// Align into the target pose, then feather only the inner face. Estimate
// lighting differences over a broad area to keep local skin detail.
function patch(ctx:CanvasRenderingContext2D,faces:Face[],index:number,image:HTMLImageElement|HTMLCanvasElement,ref:Face,[dx,dy,scale]:readonly [number,number,number]){
  const target=faces[index], t=matrix(target), inv=t.inverse();
  const center=inv.transformPoint({x:56,y:68});
  const radius=66*Math.hypot(inv.a,inv.b);
  const x=Math.floor(center.x-radius),y=Math.floor(center.y-radius),side=Math.ceil(radius*2)+2;
  if(side>Math.min(ctx.canvas.width,ctx.canvas.height)||!aligned(ref,target))return false;
  if(faces.length===1 && (x<0 || y<0 || x+side>ctx.canvas.width || y+side>ctx.canvas.height))return false;
  const donor=canvas(side,side);
  donor.setTransform(new DOMMatrix().translate(-x,-y).multiply(inv).translate(56+dx,68+dy).scale(scale).translate(-56,-68).multiply(matrix(ref)));
  donor.drawImage(image,0,0);
  const pixels=ctx.getImageData(x,y,side,side),from=donor.getImageData(0,0,side,side).data;
  const blur=canvas(side,side);
  blur.filter='blur('+Math.round(radius*.23)+'px)';
  blur.drawImage(ctx.canvas,-x,-y);
  const light=blur.getImageData(0,0,side,side).data;
  blur.clearRect(0,0,side,side);
  blur.drawImage(donor.canvas,0,0);
  const tone=blur.getImageData(0,0,side,side).data;
  const others=faces.filter(f=>f!==target).map(matrix);
  for(let j=0;j<side;j++)for(let i=0;i<side;i++){
    const u=x+i,v=y+j,k=4*(j*side+i);
    const r=Math.hypot((t.a*u+t.c*v+t.e-56)/49,(t.b*u+t.d*v+t.f-68)/64);
    if(r>=1)continue;
    // Exclude neighboring faces even if only the feathered margins overlap.
    if(others.some(m=>Math.hypot(m.a*u+m.c*v+m.e-56,m.b*u+m.d*v+m.f-68)<52))continue;
    const fade=Math.min(1,(1-r)/.34);
    const weight=fade*fade*(3-2*fade)*from[k+3]/255;
    for(let c=k;c<k+3;c++){
      const delta=Math.max(-48,Math.min(48,light[c]-tone[c]));
      pixels.data[c]+=weight*(from[c]+.25*delta-pixels.data[c]);
    }
  }
  ctx.putImageData(pixels,x,y);
  return true;
}

export function acceptCorrection(initial:number,next:number,unchanged:number[]){
  return next>=.90 && next>=initial+.015 && unchanged.every(score=>score>.995);
}

export async function correctGroup(original:string,photos:string[]){
  if(photos.length<2||photos.length>3)throw Error('Expected two or three portraits.');
  return correctFaces(original,photos,true);
}

export async function checkPortrait(original:string,reference:string,allowCorrection:boolean){
  const result=await correctFaces(original,[reference],allowCorrection);
  return {url:result.url,score:result.after[0],corrected:result.accepted.length>0};
}

async function correctFaces(original:string,photos:string[],allowCorrection:boolean){
  const analyze=await faceAnalyzer();
  const {source,faces}=await analyze(original,photos.length);
  const donors:Awaited<ReturnType<typeof analyze>>[]=[];
  for(const photo of photos)donors.push(await analyze(photo));
  const scores=faces.map(face=>donors.map(d=>similarity(face,d.faces[0])));
  const matches=matchGroup(scores);
  const accepted:number[]=[];
  const after=scores.map(row=>Math.max(...row));
  // Preserve the original bytes for strong matches and protected edits.
  // Avoid allocating multiple full-resolution buffers for very large photos.
  if(!allowCorrection || matches.every(j=>j<0) || source.width*source.height>6_000_000)
    return {url:original,accepted,scores,after};
  const ctx=canvas(source.width,source.height);
  ctx.drawImage(source,0,0);
  let verified=faces;
  for(const [i,j] of matches.entries()){
    if(j<0)continue;
    const ref=donors[j].faces[0];
    const before=ctx.getImageData(0,0,source.width,source.height);

    // Allow small position and scale adjustments in 112px aligned space.
    const variants:readonly [number,number,number][] = [
      [0,0,1],[-2,0,1],[2,0,1],[-2,0,1.06],[2,0,1.06],[-1,-1,.95],
      [0,2,.96],[0,-2,.96]
    ];
    for(const variant of variants){
      if(!patch(ctx,faces,i,donors[j].source,ref,variant))break;
      try{
        const result=await analyze(ctx.canvas,photos.length);
        const next=similarity(result.faces[i],ref);
        if(acceptCorrection(scores[i][j],next,result.faces.map((face,k)=>k===i?1:similarity(face,verified[k])))){
          verified=result.faces;
          accepted.push(i);
          after[i]=next;
          break;
        }
      }catch{ /* Keep the last verified image. */ }
      ctx.putImageData(before,0,0);
    }
  }
  return {url:accepted.length?ctx.canvas.toDataURL('image/png'):original,accepted,scores,after};
}
