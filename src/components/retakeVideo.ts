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
  const input=read(source),other=read(clip);
  try {
    checkRange(start,end,await input.computeDuration());
    const track=await other.getPrimaryVideoTrack(),original=await input.getPrimaryVideoTrack();
    if(!track||!original)throw new Error('Choose two readable video files.');
    const first=await track.getFirstTimestamp();
    const length=await track.computeDuration()-first;
    if(!(length>0))throw new Error('The replacement has no playable frames.');
    const sink=new CanvasSink(track,{width:await original.getDisplayWidth(),height:await original.getDisplayHeight(),fit:'cover',poolSize:3});
    const frames=sink.canvases();
    let used=false;
    try {
      let current=await frames.next(),next=await frames.next();
      if(current.done)throw new Error('Could not decode the replacement.');
      const result=await convert(input,progress,async sample=>{
        const t=replacementTime(sample.timestamp,start,end,length);
        if(t===null)return sample;
        while(!next.done && next.value.timestamp<=first+t){
          current=next;
          next=await frames.next();
        }
        if(current.done)throw new Error('Missing replacement frame.');
        used=true;
        return current.value.canvas;
      });
      if(!used)throw new Error('The selection contains no video frames.');
      return result;
    } finally {await frames.return();}
  } finally {input.dispose();other.dispose();}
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
