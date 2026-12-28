import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createReadStream,createWriteStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {createBrotliDecompress} from 'node:zlib';
import {randomUUID} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {requestsCleanup} from '../shared/videoCleanup';
import type {Piece} from '../shared/continuity';

let executable:Promise<string>|undefined;
async function unpack(){
  if(!process.env.VERCEL&&process.env.STUDIO_FFMPEG)return process.env.STUDIO_FFMPEG;
  const path=join(tmpdir(),randomUUID());
  await pipeline(createReadStream(join(process.cwd(),'video-runtime.br')),createBrotliDecompress(),createWriteStream(path,{mode:0o700,flags:'wx'}));
  return path;
}
export async function ff(args:string[],inspect?:(info:string)=>void){
  const bin=await (executable??=unpack());
  try{
    const result=await promisify(execFile)(bin,['-nostdin','-nostats','-v','error','-y','-filter_threads','2','-filter_complex_threads','2',...args],
      {encoding:'buffer',maxBuffer:32*1024**2,timeout:130000});
    inspect?.(result.stderr.toString());
    return result.stdout;
  }catch(e:any){
    console.error('Video processing failed',String(e.stderr||e.code).slice(-320));
    throw Error('Could not process this video. Use a readable MP4 or MOV clip.');
  }
}
const input=(file:string)=>['-protocol_whitelist','file','-format_whitelist','mov,matroska,webm','-threads','2','-i',file];
const encode=['-c:v','libx264','-threads','2','-preset','veryfast','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart'];
export async function analyze(file:string){
  const data=await ff([...input(file),'-t','30.2','-vf','fps=10,scale=24:16,format=gray','-an','-f','rawvideo','pipe:1']);
  const motion=[0];
  for(let i=384;i<data.length;i+=384){
    let change=0;
    for(let j=i;j<i+384;j++)change+=Math.abs(data[j]-data[j-384]);
    motion.push(change/384/255);
  }
  if(data.length<384*4||motion.length>301)throw Error('Use a clip up to 30 seconds.');
  return motion;
}
export async function extract(file:string,p:Piece,out:string){
  await ff(['-ss',String(p.start),...input(file),'-t',String(p.end-p.start),'-an',...encode,out]);
}
export async function anchor(file:string,out:string){
  await ff(['-sseof','-0.6',...input(file),'-vf','reverse','-frames:v','1','-q:v','2',out]);
}
async function sample(file:string){
  const data=await ff([...input(file),'-t','31','-vf','fps=10,scale=8:8,format=rgb24','-an','-f','rawvideo','pipe:1']);
  if(data.length<192)throw Error('The edited segment has no frames.');
  return {data,length:data.length/1920};
}
export function match(a:Buffer,b:Buffer){
  const diff=[0,0,0];
  let error=0;
  for(let i=0;i<192;i++){
    diff[i%3]+=(a[i]-b[i])/64;
    error+=Math.abs(a[i]-b[i])/192;
  }
  return {jump:error>38,offset:diff.map(n=>Math.max(-.045,Math.min(.045,n/255)))};
}

// Seedance pads short inputs to four seconds. Do not speed up the
// gesture and then hold a frozen frame for the rest of the edit.
export function editSpeed(model:string,duration:number,actual:number){
  if(/seedance/i.test(model)&&duration<4&&actual>=3.5&&actual>duration)return 1;
  return duration/actual;
}

export async function assemble(source:string,parts:(Piece&{file:string})[],length:number,output:string,model='',preparedStrength?:number){
  const args=input(source),filters:string[]=[],warnings:number[]=[];
  const raw=await ff([...input(source),'-frames:v','1','-vf','scale=iw:ih','-c:v','bmp','-f','image2pipe','pipe:1']);
  const w=raw.readInt32LE(18)&~1,h=Math.abs(raw.readInt32LE(22))&~1;
  if(!w||!h||w*h>9000000)throw Error('Choose a video up to 4K.');
  let timeline='',end=0,previous:Buffer|undefined,scene=false,index=0;
  const normalize='setsar=1,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS';
  function add(chain:string,duration:number,overlap=0){
    const tag='p'+index++;
    filters.push(chain+',trim=duration='+duration+',setpts=PTS-STARTPTS,fps=30,settb=AVTB['+tag+']');
    if(timeline){
      filters.push(timeline+'['+tag+']'+(overlap?
        'xfade=transition=fade:duration='+overlap+':offset='+(end-overlap):
        'concat=n=2:v=1:a=0')+',fps=30,settb=AVTB[m'+index+']');
      timeline='[m'+index+']';
    }else timeline='['+tag+']';
    end+=duration-overlap;
  }
  function gap(to:number){
    if(to-end>0.016){
      add('[0:v]trim=start='+end+':end='+to+',setpts=PTS-STARTPTS,'+normalize,to-end);
      previous=undefined;
    }
  }
  for(const [i,p] of parts.entries()){
    gap(p.start);
    args.push(...input(p.file));
    const {data,length:actual}=await sample(p.file);
    const duration=p.end-p.start;
    let color='';
    if(previous&&!scene){
      const at=Math.min(data.length-192,Math.round(p.overlap*10)*192);
      const {offset,jump}=match(previous,data.subarray(at,at+192));
      if(jump)warnings.push(Number((p.start+p.overlap).toFixed(2)));
      else color=',colorbalance=rm='+offset[0]+':gm='+offset[1]+':bm='+offset[2];
    }
    previous=data.subarray(-192);scene=p.scene;
    let chain='['+(i+1)+':v]scale='+w+':'+h+':force_original_aspect_ratio=increase,crop='+w+':'+h+
      ',setpts=(PTS-STARTPTS)*'+editSpeed(model,duration,actual)+','+normalize+color+',tpad=stop_mode=clone:stop_duration=1';
    const fadeIn=p.start-(parts[i-1]?.end??0)>.016;
    const fadeOut=(parts[i+1]?.start??length)-p.end>.016;
    // A prepared source is already clear. Anchor the opening and closing
    // frames to it so the generator cannot introduce a new edge flash.
    const prepared=Number.isFinite(preparedStrength)&&(!p.fix||requestsCleanup(p.fix));
    const anchorStart=prepared&&i===0,anchorEnd=prepared&&i===parts.length-1;
    if(fadeIn||fadeOut||prepared){
      // Blend only the edges facing untouched footage, within the user's selection.
      const fade=Math.min(.11,duration/4);
      // Limit large pixel changes in prepared repairs so small movements
      // don't leave two overlapping sets of facial features or fingers.
      const strength=Math.min(1,Math.max(0,preparedStrength??1));
      const mix=prepared?'min('+strength+',16/max(1,abs(B-A)))':'1';
      const from=fadeIn?'T/'+fade:anchorStart?'max(0,T-0.12)/'+fade:'1';
      const to=fadeOut||anchorEnd?'('+duration+'-T)/'+fade:'1';
      const weight=mix+'*min(1,min('+from+','+to+'))';
      filters.push(chain+',trim=duration='+duration+',fps=30,settb=AVTB[edit'+i+']');
      filters.push('[0:v]trim=start='+p.start+':end='+p.end+','+normalize+',fps=30,settb=AVTB[base'+i+']');
      // Restore a little luma detail lost during compositing and re-encoding.
      // Avoid sharpening chroma or unrelated styling and retake jobs.
      const sharpen=prepared?',unsharp=5:5:0.45:5:5:0':'';
      chain="[base"+i+"][edit"+i+"]blend=all_expr='A+(B-A)*"+weight+"':shortest=1"+sharpen+",tpad=stop_mode=clone:stop_duration=1";
    }
    add(chain,duration,p.overlap);
  }
  gap(length);
  await ff([...args,'-filter_complex',filters.join(';'),'-map',timeline,'-map','0:a:0?','-t',String(length),...encode,'-c:a','aac','-b:a','192k',output]);
  return warnings;
}

// Use decoded frame counts rather than container duration (which may include
// audio padding). Give every part the same clocks before concatenating.
export async function joinClips(parts:{file:string;duration?:number}[],out:string){
  if(!parts.length)throw Error('Choose a video first.');
  const args:string[]=[],filters:string[]=[];
  let width=0,height=0,streams='';
  for(const [i,{file,duration}] of parts.entries()){
    if(duration!=null&&(!Number.isFinite(duration)||duration<=0))throw Error('Invalid clip duration.');
    const trim=duration==null?[]:['-t',String(duration)];
    let audio=false;
    const frames=await ff(['-v','info',...input(file),...trim,'-map','0:v:0','-an','-vf',
      'fps=30,scale=2:2,format=gray','-f','rawvideo','pipe:1'],info=>{
      audio=/Stream #0:\d+[^\n]*Audio:/.test(info.split('Stream mapping:')[0]);
    });
    const count=frames.length/4;
    if(!count||!Number.isInteger(count))throw Error('A clip has no readable video frames.');
    if(!i){
      const bmp=await ff([...input(file),'-frames:v','1','-c:v','bmp','-f','image2pipe','pipe:1']);
      width=bmp.readInt32LE(18)&~1;height=Math.abs(bmp.readInt32LE(22))&~1;
      if(width<2||height<2||width*height>9000000)throw Error('Choose a video up to 4K.');
    }
    args.push(...trim,...input(file));
    filters.push('['+i+':v:0]setpts=PTS-STARTPTS,fps=30,scale='+width+':'+height+
      ':force_original_aspect_ratio=decrease:force_divisible_by=2,pad='+width+':'+height+
      ':(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p,tpad=stop_mode=clone:stop=1,trim=end_frame='+count+'[v'+i+']');
    const sound=audio?'['+i+':a:0]aresample=48000,aformat=channel_layouts=stereo,apad':'anullsrc=r=48000:cl=stereo';
    filters.push(sound+',atrim=end_sample='+count*1600+',asetpts=N/SR/TB[a'+i+']');
    streams+='[v'+i+'][a'+i+']';
  }
  filters.push(streams+'concat=n='+parts.length+':v=1:a=1[video][audio]');
  await ff([...args,'-filter_complex',filters.join(';'),'-map','[video]','-map','[audio]',
    ...encode,'-r','30','-c:a','aac','-b:a','192k',out]);
}
