import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import * as mb from 'mediabunny';
import type { VideoCapture } from '../../shared/videoReference';
import { faceAnalyzer } from './localLikeness';
import { chooseFrames, clamp, frameSize, motionWindow, sampleTimes, type Candidate } from './frameSelection';
import { frameEnhancer } from './frameEnhancement';

export type Portrait = {blob:Blob; capture:VideoCapture};
export type PortraitSet = {frames:Portrait[]; clip?:Blob; note:string; width:number;height:number};
type Progress=(text:string,fraction:number)=>void;
const next=()=>new Promise<void>(resolve=>setTimeout(resolve,0));
const round=(n:number)=>Math.round(n*100)/100;
const degrees=(r:number)=>Math.round(r*180/Math.PI);

function measure(detector:FaceLandmarker,canvas:HTMLCanvasElement,patch:CanvasRenderingContext2D) {
  const result=detector.detect(canvas);
  if(result.faceLandmarks.length!==1) return;
  const points=result.faceLandmarks[0], matrix=result.facialTransformationMatrixes[0].data;
  const morph=Object.fromEntries(result.faceBlendshapes[0].categories.map(c=>[c.categoryName,c.score]));
  const both=(name:string)=>round((morph[name+'Left']+morph[name+'Right'])/2);
  const pose={yaw:degrees(Math.atan2(matrix[8],matrix[10])),
    pitch:degrees(Math.asin(clamp(-matrix[9],-1,1))),roll:degrees(Math.atan2(matrix[1],matrix[5])),
    smile:both('mouthSmile'),jaw:round(morph.jawOpen),brow:round(morph.browInnerUp*.5+both('browOuterUp')*.5)};
  const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
  const left=Math.min(...xs),top=Math.min(...ys),right=Math.max(...xs),bottom=Math.max(...ys);
  const w=(right-left)*canvas.width,h=(bottom-top)*canvas.height;
  if(w<55||h<65||left<-.02||right>1.02||top<-.08||bottom>1.05) return;
  // Measure face detail only, so sharp scenery cannot outweigh a blurred subject.
  patch.drawImage(canvas,left*canvas.width+.12*w,top*canvas.height+.14*h,w*.76,h*.78,0,0,96,96);
  const data=patch.getImageData(0,0,96,96).data;
  const gray=new Uint8Array(96*96),signature=new Uint8Array(144);
  let light=0,clip=0,edges=0;
  for(let i=0;i<gray.length;i++){
    const g=gray[i]=(data[i*4]+2*data[i*4+1]+data[i*4+2])>>2;
    light+=g;if(g<10||g>245)clip++;
    if(i>=96&&i%96)edges+=Math.min(35,Math.abs(2*g-gray[i-1]-gray[i-96]));
  }
  for(let y=0;y<12;y++)for(let x=0;x<12;x++)signature[y*12+x]=gray[(y*8+4)*96+x*8+4];
  const n=gray.length,mean=light/n;
  if(mean<18||mean>243||clip/n>.48||edges/n<1.2)return;
  const quality=.45*clamp((edges/n-1.2)/11)+.2*clamp(w/195)+.18*clamp(1-Math.abs(mean-131)/145)
    +.17*(1-both('eyeBlink'))-.55*clip/n-.09*clamp(Math.abs(pose.roll)/36);
  return {...pose,signature,quality:both('eyeBlink')>.65?0:quality};
}

async function scan(track:mb.InputVideoTrack,start:number,duration:number,count:number,progress:Progress,signal:AbortSignal){
  const stamps=sampleTimes(duration,count).map(t=>t+start);
  const analyze=await faceAnalyzer();
  signal.throwIfAborted();
  const detector=await FaceLandmarker.createFromOptions(await FilesetResolver.forVisionTasks('/skin/runtime'),{
    baseOptions:{modelAssetPath:'/skin/face_landmarker.task',delegate:'CPU'},numFaces:2,
    outputFaceBlendshapes:true,outputFacialTransformationMatrixes:true,runningMode:'IMAGE',
  });
  try {
    const size=frameSize(await track.getDisplayWidth(),await track.getDisplayHeight(),640);
    const canvas=Object.assign(document.createElement('canvas'),size);
    const ctx=canvas.getContext('2d',{willReadFrequently:true})!;
    const patch=document.createElement('canvas').getContext('2d',{willReadFrequently:true})!;
    patch.canvas.width=patch.canvas.height=96;
    const candidates:Candidate[]=[];
    const sink=new mb.CanvasSink(track,{...size,fit:'fill',poolSize:2});
    let i=0,previous=-Infinity;
    for await (const sample of sink.canvasesAtTimestamps(stamps)) {
      signal.throwIfAborted();
      progress('Checking faces and angles · '+(++i)+' / '+stamps.length,.04+.59*i/stamps.length);
      if(!sample || sample.timestamp<=previous)continue;
      previous=sample.timestamp;
      ctx.drawImage(sample.canvas,0,0);
      const measured=measure(detector,canvas,patch);
      if(measured){
        try {
          const {faces}=await analyze(canvas);
          candidates.push({...measured,vector:faces[0].vector,time:Math.max(0,sample.timestamp-start)});
        } catch(error) {
          if(!(error instanceof Error) || !/Face not detected|Unclear or multiple faces/.test(error.message))throw error;
        }
      }
      await next();
    }
    return candidates;
  } finally {detector.close();}
}

async function silentTake(track:mb.InputVideoTrack,start:number,end:number,progress:Progress,signal:AbortSignal) {
  const size=frameSize(await track.getDisplayWidth(),await track.getDisplayHeight(),1280);
  const canvas=document.createElement('canvas');
  canvas.width=Math.round(size.width/2)*2;canvas.height=Math.round(size.height/2)*2;
  const ctx=canvas.getContext('2d')!;
  const output=new mb.Output({format:new mb.Mp4OutputFormat(),target:new mb.BufferTarget()});
  const frames=new mb.CanvasSource(canvas,{codec:'avc',bitrate:2_800_000});
  output.addVideoTrack(frames,{frameRate:24});
  const sink=new mb.CanvasSink(track,{width:canvas.width,height:canvas.height,fit:'fill',poolSize:2});
  const stamps=Array.from({length:Math.floor((end-start)*24)},(_,i)=>start+i/24);
  await output.start();
  try {
    let index=0;
    for await(const frame of sink.canvasesAtTimestamps(stamps)){
      signal.throwIfAborted();
      if(!frame) throw Error('Missing video frame.');
      ctx.drawImage(frame.canvas,0,0);
      await frames.add(index/24,1/24);
      progress('Saving a silent motion sample',.9+.1*(++index)/stamps.length);
    }
    frames.close();
    await output.finalize();
    return new Blob([output.target.buffer!],{type:'video/mp4'});
  } catch(error) {await output.cancel().catch(()=>{});throw error;}
}

export async function extractPortraits(file:File,count:number,withMotion:boolean,progress:Progress,signal:AbortSignal):Promise<PortraitSet>{
  const input=new mb.Input({formats:mb.ALL_FORMATS,source:new mb.BlobSource(file)});
  try {
    progress('Opening video on this device',.01);
    const track=await input.getPrimaryVideoTrack();
    if(!track || !await track.canDecode())throw Error('This browser cannot read the video. Try an H.264 MP4.');
    const start=await track.getFirstTimestamp(),duration=await track.computeDuration()-start;
    if(!Number.isFinite(duration)||duration<=0)throw Error('Choose a video with a readable duration.');
    progress('Loading face analysis',.03);
    const candidates=await scan(track,start,duration,count,progress,signal);
    const {selected,same}=chooseFrames(candidates,count);
    signal.throwIfAborted();
    const size=frameSize(await track.getDisplayWidth(),await track.getDisplayHeight());
    const target=Object.assign(document.createElement('canvas'),size);
    const ctx=target.getContext('2d',{willReadFrequently:true})!;
    ctx.imageSmoothingQuality='high';
    const sink=new mb.CanvasSink(track,{poolSize:1});
    const enhance=await frameEnhancer();
    const frames:Portrait[]=[];
    try {
      for(const shot of selected){
        signal.throwIfAborted();
        progress('Enhancing skin and light · '+(frames.length+1)+' / '+selected.length,.64+.25*frames.length/selected.length);
        await next();
        const picture=await sink.getCanvas(start+shot.time+.000001);
        if(!picture || Math.abs(picture.timestamp-start-shot.time)>.002)throw Error('Could not reopen the selected frame.');
        ctx.drawImage(picture.canvas,0,0,size.width,size.height);
        enhance.apply(ctx);
        const blob=await new Promise<Blob>((resolve,reject)=>target.toBlob(b=>b?resolve(b):reject(Error('Failed to export frame.')),'image/jpeg',.965));
        const {time,yaw,pitch,roll,smile,brow,jaw}=shot;
        frames.push({blob,capture:{time:round(time),yaw,pitch,roll,smile,brow,jaw}});
      }
    } finally {enhance.close();}
    const window=motionWindow(same,duration);
    let clip:Blob|undefined,note='';
    if(withMotion && window){
      frames[0].capture.motion=window.motion;
      try {clip=await silentTake(track,window.start+start,window.end+start,progress,signal);}
      catch {signal.throwIfAborted();note='Motion cues captured. This browser could not encode a silent MP4.';}
    } else if(withMotion) note='Photos only. For motion, use at least 3 seconds with the same face continuously visible.';
    return {...size,frames,clip,note};
  } finally {input.dispose();}
}
