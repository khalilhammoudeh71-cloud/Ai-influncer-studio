import {ALL_FORMATS, BlobSource, BufferTarget, CanvasSink, Conversion, Input, Mp4OutputFormat, Output, QUALITY_HIGH, type VideoSample} from 'mediabunny';

export function checkRange(start:number,end:number,duration:number){
  if(![start,end,duration].every(Number.isFinite)||start<0||end>duration+0.001||end-start<0.4999)
    throw new Error('Select at least half a second within the video.');
}
export function replacementTime(t:number,start:number,end:number,length:number){
  return t<start||t>=end ? null : (t-start)*length/(end-start);
}
function read(blob:Blob){return new Input({source:new BlobSource(blob),formats:ALL_FORMATS});}

export async function convert(input:Input, progress:(n:number)=>void, process?:(s:VideoSample)=>Promise<VideoSample|HTMLCanvasElement|OffscreenCanvas>,trim?:{start:number;end:number}){
  const target=new BufferTarget();
  const output=new Output({format:new Mp4OutputFormat(),target});
  const job=await Conversion.init({input,output,tracks:'primary',trim,
    video:{codec:'avc',forceTranscode:true,allowTransformationMetadata:false,quality:QUALITY_HIGH,process},
    audio:trim?{discard:true}:undefined});
  const video=await input.getPrimaryVideoTrack();
  const audio=await input.getPrimaryAudioTrack();
  if(!job.isValid||!video||!job.utilizedTracks.includes(video)||(!trim&&audio&&!job.utilizedTracks.includes(audio)))
    throw new Error('This browser cannot export these tracks. Try an H.264 MP4 with AAC audio in Chrome.');
  job.onProgress=progress;
  await job.execute();
  return new Blob([target.buffer!],{type:'video/mp4'});
}

export async function extractRange(source:Blob,start:number,end:number,progress:(n:number)=>void){
  const input=read(source);
  try {
    checkRange(start,end,await input.computeDuration());
    return await convert(input,progress,undefined,{start,end});
  } finally {input.dispose();}
}

export async function spliceRange(source:Blob,clip:Blob,start:number,end:number,progress:(n:number)=>void){
  return spliceRanges(source,[{clip,start,end}],progress);
}

export async function videoLength(source:Blob){
  const input=read(source);
  try{
    const track=await input.getPrimaryVideoTrack();
    if(!track)throw Error('Choose a readable video file.');
    return await track.computeDuration();
  }finally{input.dispose()}
}

type Replacement={start:number;end:number;clip:Blob};
async function decoder(part:Replacement,width:number,height:number){
  const other=read(part.clip);
  try{
    const track=await other.getPrimaryVideoTrack();
    if(!track)throw Error('Missing edited video track.');
    const first=await track.getFirstTimestamp();
    const length=await track.computeDuration()-first;
    if(!(length>0))throw Error('The replacement has no playable frames.');
    const frames=new CanvasSink(track,{width,height,fit:'cover',poolSize:3}).canvases();
    let current=await frames.next(),next=await frames.next();
    return {
      async at(t:number){
        while(!next.done&&next.value.timestamp<=first+t*length){
          current=next;
          next=await frames.next();
        }
        if(current.done)throw Error('Missing replacement frame.');
        return current.value.canvas;
      },
      async close(){try{await frames.return()}finally{other.dispose()}}
    };
  }catch(e){other.dispose();throw e}
}

// A short dissolve inside the replacement keeps untouched frames intact.
export function cutWeight(t:number,start:number,end:number,duration:number){
  const fade=Math.min(.11,(end-start)/4);
  return Math.max(0,Math.min(1,start>0?(t-start)/fade:1,end<duration-.016?(end-t)/fade:1));
}

// Keep the original frame clock and audio. Decode only one generated part at a time.
export async function spliceRanges(source:Blob,parts:Replacement[],progress:(n:number)=>void){
  const input=read(source);
  let active:Awaited<ReturnType<typeof decoder>>|undefined;
  try{
    const original=await input.getPrimaryVideoTrack();
    if(!original)throw Error('Choose a readable video.');
    const duration=await input.computeDuration();
    parts.forEach((p,i)=>{
      checkRange(p.start,p.end,duration);
      if(i&&p.start<parts[i-1].end-.00001)throw Error('Overlapping edits.');
    });
    const width=await original.getDisplayWidth(),height=await original.getDisplayHeight();
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d')!;
    let index=-1;
    const used=new Set<number>();
    const result=await convert(input,progress,async sample=>{
      const t=sample.timestamp;
      const i=parts.findIndex(p=>p.start<=t&&t<p.end);
      if(i<0)return sample;
      const part=parts[i];
      if(index!==i){
        await active?.close();
        active=undefined;
        active=await decoder(part,width,height);
        index=i;
      }
      used.add(i);
      const replacement=await active!.at((t-part.start)/(part.end-part.start));
      const opacity=cutWeight(t,part.start,part.end,duration);
      if(opacity>=1)return replacement;
      sample.draw(ctx,0,0);
      ctx.globalAlpha=opacity;
      ctx.drawImage(replacement,0,0);
      ctx.globalAlpha=1;
      return canvas;
    });
    if(used.size!==parts.length)throw Error('A selection contains no video frames.');
    return result;
  }finally{try{await active?.close()}finally{input.dispose()}}
}

export async function scanCopy(source:Blob){
  const input=read(source);
  try{
    const track=await input.getPrimaryVideoTrack(),audio=await input.getPrimaryAudioTrack();
    if(!track)throw Error('No video track found.');
    const target=new BufferTarget();
    const output=new Output({format:new Mp4OutputFormat(),target});
    const job=await Conversion.init({input,output,tracks:'primary',
      video:{codec:'avc',forceTranscode:true,width:Math.min(512,track.displayWidth),frameRate:6,bitrate:490000},
      audio:{codec:'aac',bitrate:64000}});
    if(!job.isValid||!job.utilizedTracks.includes(track)||audio&&!job.utilizedTracks.includes(audio))
      throw Error('Cannot prepare this video. Try H.264 MP4 with AAC audio in Chrome.');
    await job.execute();
    if(target.buffer!.byteLength>2920000)throw Error('Scan copy is too large. Choose a shorter clip.');
    return new Blob([target.buffer!],{type:'video/mp4'});
  }finally{input.dispose()}
}
