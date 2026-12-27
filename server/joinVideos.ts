import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {joinClips} from './videoAssembly';
import {bucket} from './videoProject';

export function privateVideoPath(value:unknown,user:string){
  const prefix='supabase-media://'+user+'/video/';
  if(!user||typeof value!=='string'||!value.startsWith(prefix)||
    !/^(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:mp4|mov|webm|mkv|quicktime|x-matroska)$/i.test(value.slice(prefix.length)))
    throw Error('Use video clips from your own workspace.');
  return value.slice('supabase-media://'.length);
}

export async function joinVideos(user:string,refs:unknown,durations:unknown,storage=bucket()){
  if(!Array.isArray(refs)||!refs.length)throw Error('Choose at least one clip.');
  const paths=refs.map(ref=>privateVideoPath(ref,user));
  if(durations!==undefined&&(!Array.isArray(durations)||durations.length!==paths.length||
    durations.some(d=>d!==null&&(!Number.isFinite(d)||d<=0))))throw Error('Invalid clip duration.');
  const folder=await mkdtemp(join(tmpdir(),'join-'));
  try{
    const parts=[];
    let bytes=0;
    for(const [i,path] of paths.entries()){
      const {data,error}=await storage.download(path);
      if(error||!data)throw Error('Could not read clip '+(i+1)+'.');
      bytes+=data.size;
      if(bytes>180*1024*1024)throw Error('Choose clips totaling up to 180 MB.');
      const file=join(folder,i+'.mp4');
      await writeFile(file,new Uint8Array(await data.arrayBuffer()));
      parts.push({file,duration:Array.isArray(durations)?durations[i]??undefined:undefined});
    }
    const output=join(folder,'joined.mp4');
    await joinClips(parts,output);
    const key=user+'/video/'+randomUUID()+'.mp4';
    const uploaded=await storage.upload(key,await readFile(output),{contentType:'video/mp4'});
    if(uploaded.error)throw Error('Could not save the joined video to your workspace.');
    const {data,error}=await storage.createSignedUrl(key,604800);
    if(error||!data?.signedUrl)throw Error('Could not open the joined video.');
    return data.signedUrl;
  }finally{await rm(folder,{recursive:true,force:true})}
}
