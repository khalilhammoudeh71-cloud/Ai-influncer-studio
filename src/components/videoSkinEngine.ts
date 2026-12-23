import {createFilter} from './skinFilter';
export {createFilter};
import {ALL_FORMATS,BlobSource,Input} from 'mediabunny';
import {convert} from './retakeVideo';
import type {SkinArea} from './photoEdits';

export async function enhanceVideo(file:Blob,area:SkinArea,strength:number,progress:(n:number)=>void,signal:AbortSignal){
  const input=new Input({source:new BlobSource(file),formats:ALL_FORMATS});
  try{
    const filter=await createFilter(area,strength);
    try{
      const output=await convert(input,progress,async sample=>{
        signal.throwIfAborted();
        return filter.process(sample.displayWidth,sample.displayHeight,sample.timestamp,ctx=>sample.draw(ctx,0,0));
      });
      if(!filter.detected())throw Error('No skin detected in this area. Try another selection.');
      return output;
    }finally{filter.close()}
  }finally{input.dispose()}
}
