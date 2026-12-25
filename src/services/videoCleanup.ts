import type {Section} from '../../shared/continuity';

import {cleanupRanges} from '../../shared/videoCleanup';

export async function prepareEditSource(source:Blob,prompt:string,sections:Section[]|undefined,
  length:number,progress:(s:string)=>void){
  const ranges=cleanupRanges(prompt,sections,length);
  if(!ranges.length)return source;
  progress('Checking for passing obstructions…');
  try{
    const {clearObstruction}=await import('../components/obstructionRepair');
    return await clearObstruction(source,n=>progress('Preparing video for AI editing… '+Math.round(n*100)+'%'),ranges);
  }catch{
    // Unsupported local codecs and clips without stable frames still work
    // with the provider. Never retry a paid job as part of preparation.
    progress('Using the original clip for AI editing…');
    return source;
  }
}
