import type {SkinArea} from './photoEdits';

export function skinWeights(face:Float32Array,body:Float32Array,area:SkinArea,prior?:Float32Array){
  const mask=new Float32Array(face.length);
  for(let i=0;i<mask.length;i++){
    const confidence=area==='Face'?face[i]:area==='Body'?body[i]:face[i]+body[i];
    const value=Math.min(1,Math.max(0,(confidence-.5)*2.5));
    // Dampen small fluctuations but discard history when a person moves.
    mask[i]=prior&&Math.abs(prior[i]-value)<.3?prior[i]*.4+value*.6:value;
  }
  return mask;
}

export function soften(data:Uint8ClampedArray,blur:Uint8ClampedArray,w:number,h:number,
  mask:Float32Array,mw:number,mh:number,strength:number,highlight=false){
  let total=0;
  for(let y=0;y<h;y++){
    const row=Math.floor(y*mh/h)*mw;
    for(let x=0;x<w;x++){
      const weight=mask[row+Math.floor(x*mw/w)];
      if(!weight)continue;
      total+=weight;
      const k=(y*w+x)*4;
      const edge=Math.max(Math.abs(data[k]-blur[k]),Math.abs(data[k+1]-blur[k+1]),Math.abs(data[k+2]-blur[k+2]));
      const mix=highlight?weight*.65:weight*strength*.85/(1+(edge/22)**2);
      for(let c=0;c<3;c++){
        const target=highlight?(c===0?12:230):blur[k+c];
        data[k+c]+=(target-data[k+c])*mix;
      }
    }
  }
  return total/(w*h);
}
