import {ALL_FORMATS,BlobSource,CanvasSink,Input} from 'mediabunny';
import {convert} from './retakeVideo';

// Compare low-resolution texture and brightness in small regions before
// touching the full-size video. Require matching context on both sides.
const grid=24, side=grid*8, count=grid*grid;
type Stats={mean:Float32Array;detail:Float32Array};
function describe(ctx:CanvasRenderingContext2D,frame:CanvasImageSource):Stats{
  ctx.drawImage(frame,0,0,side,side);
  const pixels=ctx.getImageData(0,0,side,side).data;
  const mean=new Float32Array(count),detail=new Float32Array(count);
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const cell=(y>>3)*grid+(x>>3),i=(y*side+x)*4+1;
    mean[cell]+=pixels[i]/64;
    if(x%8)detail[cell]+=Math.abs(pixels[i]-pixels[i-4])/112;
    if(y%8)detail[cell]+=Math.abs(pixels[i]-pixels[i-4*side])/112;
  }
  return {mean,detail};
}
export function detailLoss(before:Stats,now:Stats,after:Stats){
  let lost=0,stable=0;
  for(let i=0;i<count;i++){
    if(Math.abs(before.mean[i]-after.mean[i])>20)continue;
    stable++;
    const base=Math.min(before.detail[i],after.detail[i]);
    if(base>4 && now.detail[i]<base*.4 &&
      Math.abs(now.mean[i]-(before.mean[i]+after.mean[i])/2)>22)lost++;
  }
  return stable>count*.65 && lost>count*.07;
}
function surface(width:number,height:number,read=false){
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  return canvas.getContext('2d',{willReadFrequently:read})!;
}
export async function clearObstruction(source:Blob,progress:(n:number)=>void,regions?:{start:number;end:number}[]){
  const input=new Input({source:new BlobSource(source),formats:ALL_FORMATS});
  try{
    const track=await input.getPrimaryVideoTrack();
    if(!track)throw Error('Choose a readable video.');
    const duration=await input.computeDuration();
    if(duration>30.05||duration<1.1)throw Error('Choose a clip between 1.1 and 30 seconds.');
    const first=await track.getFirstTimestamp();
    const small=surface(side,side,true),stats:Stats[]=[];
    const times=Array.from({length:Math.floor((duration-first)*12)},(_,i)=>first+i/12);
    const sink=new CanvasSink(track,{width:side,height:side,fit:'fill',poolSize:1});
    for await(const frame of sink.canvasesAtTimestamps(times)){
      if(!frame)throw Error('Could not read motion frames.');
      stats.push(describe(small,frame.canvas));
      progress(.35*stats.length/times.length);
    }
    const events:{start:number;end:number}[]=[];
    for(let i=6;i<stats.length-6;i++){
      if(!detailLoss(stats[i-6],stats[i],stats[i+6]))continue;
      const last=events.at(-1);
      if(last&&times[i]-.38<=last.end)last.end=times[i]+.38;
      else events.push({start:times[i]-.38,end:times[i]+.38});
    }
    const brief=events.filter(e=>e.end-e.start<=1.35&&
      (!regions||regions.some(r=>r.start<e.end&&r.end>e.start)));
    if(!brief.length)throw Error('No brief obstruction with clear frames on both sides was found. Try a manual retake.');
    const width=await track.getDisplayWidth(),height=await track.getDisplayHeight();
    const output=surface(width,height),patch=surface(width,height);
    const mask=surface(grid,grid),alpha=mask.createImageData(grid,grid);
    const full=new CanvasSink(track);
    let active:typeof brief[number]|undefined;
    let context:Awaited<ReturnType<typeof full.getCanvas>>=null;
    let left:Stats,right:Stats;
    return await convert(input,n=>progress(.35+n*.65),async sample=>{
      const t=sample.timestamp,event=brief.find(e=>t>=e.start&&t<=e.end);
      if(!event)return sample;
      const range=regions?.find(r=>t>=r.start&&t<r.end);
      if(regions&&!range)return sample;
      if(event!==active){
        context=await full.getCanvas(event.start);
        const end=await full.getCanvas(event.end);
        if(!context||!end)throw Error('Missing clear reference frames.');
        left=describe(small,context.canvas);right=describe(small,end.canvas);
        active=event;
      }
      sample.draw(output,0,0);
      const now=describe(small,output.canvas);
      const fade=Math.min(1,(t-event.start)/.12,(event.end-t)/.12,
        range?(t-range.start)/.06:1,range?(range.end-t)/.06:1);
      const weights=new Float32Array(count);
      for(let i=0;i<count;i++){
        const delta=Math.min(Math.abs(now.mean[i]-left.mean[i]),Math.abs(now.mean[i]-right.mean[i]));
        const ratio=now.detail[i]/Math.max(2,(left.detail[i]+right.detail[i])/2);
        weights[i]=Math.max(0,Math.min(1,(delta-4)/12,(1.08-ratio)*4));
      }
      // Fill holes inside broad obstructions, but keep isolated movement.
      for(let i=0;i<count;i++){
        const x=i%grid,y=Math.floor(i/grid);
        let sum=0,n=0;
        for(let row=Math.max(0,y-1);row<=Math.min(grid-1,y+1);row++)
          for(let col=Math.max(0,x-1);col<=Math.min(grid-1,x+1);col++){
            sum+=weights[row*grid+col];n++;
          }
        const coverage=sum/n;
        const weight=Math.min(1,Math.max(weights[i]*Math.min(1,coverage*2), (coverage-.18)*3.3));
        alpha.data[i*4+3]=255*fade*Math.max(0,weight);
      }
      mask.putImageData(alpha,0,0);
      patch.globalCompositeOperation='copy';
      patch.drawImage(context!.canvas,0,0);
      patch.globalCompositeOperation='destination-in';
      patch.drawImage(mask.canvas,0,0,width,height);
      output.drawImage(patch.canvas,0,0);
      return output.canvas;
    });
  }finally{input.dispose()}
}
