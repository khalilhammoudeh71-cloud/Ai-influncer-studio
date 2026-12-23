import {Jimp} from 'jimp';
import type {FaceFocus as Focus} from '../shared/photoFrame';
const read=(url:string)=>Jimp.read(Buffer.from(url.slice(url.indexOf(',')+1),'base64'));
const png=async(image:{getBuffer(mime:"image/png"):Promise<Buffer>})=>'data:image/png;base64,'+(await image.getBuffer('image/png')).toString('base64');

export async function focusFace(url:string,focus:Focus){
  const {x,y,width}=focus;
  if(![x,y,width].every(Number.isFinite)||x<0||x>1||y<0||y>1||width<0.04||width>0.6)throw Error('Choose a valid face region.');
  const original=await read(url);
  const w=original.width,h=original.height;
  const cx=x*w,cy=y*h,rx=width*w/2,ry=rx*1.32;
  const size=Math.min(w,h,Math.max(64,Math.round(rx*6)));
  const left=Math.max(0,Math.min(w-size,Math.round(cx-size/2)));
  const top=Math.max(0,Math.min(h-size,Math.round(cy-size/2)));
  const crop=original.clone().crop({x:left,y:top,w:size,h:size}).resize({w:1024,h:1024});
  return {input:await png(crop),mask:undefined,async finish(result:string){
    const edited=await read(result);
    if(Math.abs(edited.width/edited.height-1)>0.025)throw Error('Face edit changed the framing. Original preserved.');
    edited.resize({w:size,h:size});
    const src=edited.bitmap.data,dst=original.bitmap.data;
    for(let j=0;j<size;j++)for(let i=0;i<size;i++){
      const distance=Math.hypot((left+i-cx)/rx,(top+j-cy)/ry);
      if(distance>=1)continue;
      const weight=Math.min(1,(1-distance)/0.18);
      const a=4*(j*size+i),b=4*((top+j)*w+left+i);
      for(let k=0;k<3;k++)dst[b+k]=Math.round(dst[b+k]*(1-weight)+src[a+k]*weight);
    }
    return png(original);
  }};
}
