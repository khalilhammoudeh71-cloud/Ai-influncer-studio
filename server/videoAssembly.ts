import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createReadStream,createWriteStream} from 'node:fs';
import {pipeline} from 'node:stream/promises';
import {createBrotliDecompress} from 'node:zlib';
import {randomUUID} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {Piece} from '../shared/continuity';

let executable:Promise<string>|undefined;
async function unpack(){
  if(!process.env.VERCEL&&process.env.STUDIO_FFMPEG)return process.env.STUDIO_FFMPEG;
  const path=join(tmpdir(),randomUUID());
  await pipeline(createReadStream(join(process.cwd(),'video-runtime.br')),createBrotliDecompress(),createWriteStream(path,{mode:0o700,flags:'wx'}));
  return path;
}
async function ff(args:string[]){
  const bin=await (executable??=unpack());
  try{
    return (await promisify(execFile)(bin,['-nostdin','-nostats','-v','error','-y','-filter_threads','2','-filter_complex_threads','2',...args],
      {encoding:'buffer',maxBuffer:32*1024**2,timeout:130000})).stdout;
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

export async function assemble(source:string,parts:(Piece&{file:string})[],length:number,output:string){
  const args=input(source),filters:string[]=[],warnings:number[]=[];
  const raw=await ff([...input(source),'-frames:v','1','-vf','scale=iw:ih','-c:v','bmp','-f','image2pipe','pipe:1']);
  const w=raw.readInt32LE(18)&~1,h=Math.abs(raw.readInt32LE(22))&~1;
  if(!w||!h||w*h>9000000)throw Error('Choose a video up to 4K.');
  let timeline='',end=0,previous:Buffer|undefined,scene=false,index=0;
  const normalize='fps=30,setsar=1,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS';
  function add(chain:string,duration:number,overlap=0){
    const tag='p'+index++;
    filters.push(chain+',trim=duration='+duration+',setpts=PTS-STARTPTS['+tag+']');
    if(timeline){
      filters.push(timeline+'['+tag+']'+(overlap?
        'xfade=transition=fade:duration='+overlap+':offset='+(end-overlap):
        'concat=n=2:v=1:a=0')+',settb=AVTB[m'+index+']');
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
    add('['+(i+1)+':v]scale='+w+':'+h+':force_original_aspect_ratio=increase,crop='+w+':'+h+
      ',setpts=(PTS-STARTPTS)*'+duration/actual+','+normalize+color+',tpad=stop_mode=clone:stop_duration=1',duration,p.overlap);
  }
  gap(length);
  await ff([...args,'-filter_complex',filters.join(';'),'-map',timeline,'-map','0:a:0?','-t',String(length),...encode,'-c:a','aac','-b:a','192k',output]);
  return warnings;
}
