import {Jimp} from 'jimp';
import {framePlan,type PhotoFrame} from '../shared/photoFrame';

const decode=(url:string)=>Jimp.read(Buffer.from(url.slice(url.indexOf(',')+1),'base64'));
const png=async(img:{getBuffer(mime:'image/png'):Promise<Buffer>})=>'data:image/png;base64,'+(await img.getBuffer('image/png')).toString('base64');

export async function preparePhotoFrame(url:string,frame:PhotoFrame,mask?:string){
  const source=await decode(url);
  if(frame.kind==='extend' && (!Array.isArray(frame.directions)||!Number.isFinite(frame.zoom))) throw Error('Invalid expansion settings');
  // Keep the working canvas bounded even at maximum zoom.
  source.scaleToFit({w:Math.min(source.width,1536),h:Math.min(source.height,1536)});
  const p=framePlan(source.width,source.height,frame);
  const scale=1024/p.size;
  const px=(n:number)=>Math.round(n*scale);
  const x=px(p.x+p.left),y=px(p.y+p.top);
  const dims={w:Math.max(1,px(source.width)),h:Math.max(1,px(source.height))};
  const square=(color:number)=>new Jimp({width:1024,height:1024,color});
  const extending=frame.kind==='extend';
  const input=square(extending?0x000000ff:0x808080ff).composite(source.clone().resize(dims),x,y);
  let stencil:string|undefined;
  if(extending){
    // Put the generated transition under the restored source, never at its visible edge.
    const insetX=Math.min(20,Math.floor((dims.w-1)/4));
    const insetY=Math.min(20,Math.floor((dims.h-1)/4));
    const keep=new Jimp({width:dims.w-2*insetX,height:dims.h-2*insetY,color:0x000000ff});
    stencil=await png(square(0xffffffff).composite(keep,x+insetX,y+insetY));
    // Replicate edge colors so latent downsampling cannot sample a black frame.
    for(let j=Math.max(0,y-24);j<Math.min(1024,y+dims.h+24);j++){
      for(let i=Math.max(0,x-24);i<Math.min(1024,x+dims.w+24);i++){
        const u=Math.max(x,Math.min(i,x+dims.w-1)),v=Math.max(y,Math.min(j,y+dims.h-1));
        if(i!==u||j!==v)input.setPixelColor(input.getPixelColor(u,v),i,j);
      }
    }
  }else if(mask){
    const region=(await decode(mask)).resize(dims);
    const padded=square(0x000000ff);
    for(let row=0;row<dims.h;row++){
      region.bitmap.data.copy(padded.bitmap.data,4*((row+y)*1024+x),4*row*dims.w,4*(row+1)*dims.w);
    }
    stencil=await png(padded);
  }
  return {input:await png(input),mask:stencil,finish:async(result:string)=>{
    const image=await decode(result);
    const sx=image.width/p.size, sy=image.height/p.size;
    const maxSide=Math.min(p.size,3072);
    const ratio=maxSide/p.size;
    image.crop({x:Math.round(p.x*sx),y:Math.round(p.y*sy),w:Math.max(1,Math.round(p.w*sx)),h:Math.max(1,Math.round(p.h*sy))})
      .resize({w:Math.max(1,Math.round(p.w*ratio)),h:Math.max(1,Math.round(p.h*ratio))});
    if(extending)image.composite(source.resize({w:Math.round(source.width*ratio),h:Math.round(source.height*ratio)}),Math.round(p.left*ratio),Math.round(p.top*ratio));
    return png(image);
  }};
}
