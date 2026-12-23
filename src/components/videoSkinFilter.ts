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
  mask:Float32Array,mw:number,mh:number,strength:number,highlight=false,photo?: "skin" | "portrait"){
  // Keep a stable luminance plane for stills. Fine contrast is the difference
  // between a pixel and its immediate neighbourhood, independent of skin tone.
  const luma=photo ? new Uint8ClampedArray(w*h) : undefined;
  if(luma) {
    for(let i=0;i<luma.length;i++){
      const k=i*4;
      luma[i]=(data[k]+2*data[k+1]+data[k+2])/4;
    }
  }
  const radius=Math.max(2,Math.round(Math.min(w,h)/180));
  let total=0;
  for(let y=0;y<h;y++){
    const row=Math.floor(y*mh/h)*mw;
    for(let x=0;x<w;x++){
      const weight=mask[row+Math.floor(x*mw/w)];
      if(!weight)continue;
      total+=weight;
      const k=(y*w+x)*4;
      const edge=Math.max(Math.abs(data[k]-blur[k]),Math.abs(data[k+1]-blur[k+1]),Math.abs(data[k+2]-blur[k+2]));
      // A broad contrast change near a pixel marks a feature (lips, eyes, hair).
      // Limit smoothing across that boundary even if the segmenter includes it.
      let protection=1, correction=0;
      if(luma && !highlight){
        const i=y*w+x;
        const left=k-4*Math.min(x,radius),right=k+4*Math.min(w-x-1,radius);
        const up=k-4*w*Math.min(y,radius),down=k+4*w*Math.min(h-y-1,radius);
        const gradient=Math.max(Math.abs(blur[left+1]-blur[right+1]),Math.abs(blur[up+1]-blur[down+1]));
        const light=luma[i];
        const neighbour=(luma[x?i-1:i]+luma[x<w-1?i+1:i]+luma[y?i-w:i]+luma[y<h-1?i+w:i])/4;
        const detail=Math.max(-12,Math.min(12,(light-neighbour)*.72));
        const surrounding=(blur[left+1]+blur[right+1]+blur[up+1]+blur[down+1])/4;
        // Reduce local dips more than even midtones. Roll off near specular highlights.
        const shadow=Math.max(0,Math.min(10,surrounding-blur[k+1]));
        const lift=photo==="portrait" ? (6+shadow)*Math.max(0,1-Math.abs(light-115)/100) : 0;
        correction=detail+lift;
        protection=.84*Math.min(1,light/40,(255-light)/38)/(1+(gradient/22)**4);
      }
      const mix=highlight?weight*.65:weight*strength*protection*.85/(1+(edge/22)**2);
      for(let c=0;c<3;c++){
        const target=highlight?(c===0?12:230):blur[k+c]+correction;
        data[k+c]+=(target-data[k+c])*mix;
      }
    }
  }
  return total/(w*h);
}
