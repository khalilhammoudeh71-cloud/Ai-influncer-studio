import {Jimp} from 'jimp';
import {repairBoxes} from '../shared/repair';

const decode=(data:string)=>Jimp.read(Buffer.from(data.slice(data.indexOf(',')+1),'base64'));

// Work on a square context crop. Only copy the feathered selection back.
export async function prepareRepair(url:string,regions:unknown){
  const image=await decode(url);
  if(image.width*image.height>24000000 || Math.max(image.width,image.height)>8192)throw Error("Use a smaller photo for repair.");
  const {width:w,height:h}=image;
  const boxes=repairBoxes(regions).map(([y,x,b,r])=>[x*w/1000,y*h/1000,r*w/1000,b*h/1000]);
  if(!boxes.length)throw Error('Select a repair area first.');
  const min=(i:number)=>Math.min(...boxes.map(box=>box[i]));
  const max=(i:number)=>Math.max(...boxes.map(box=>box[i]));
  const left=min(0),top=min(1),right=max(2),bottom=max(3);
  const size=Math.min(Math.max(w,h), Math.max(256,Math.ceil(Math.max(right-left,bottom-top)*2.2)));
  const origin=(center:number,limit:number)=>Math.round(size>limit?(limit-size)/2:Math.max(0,Math.min(limit-size,center-size/2)));
  const x=origin((left+right)/2,w),y=origin((top+bottom)/2,h);
  const input=new Jimp({width:size,height:size,color:0x808080ff}).composite(image,-x,-y);
  const encode=async(im:typeof image)=>'data:image/png;base64,'+(await im.getBuffer('image/png')).toString('base64');
  return {input:await encode(input),mask:undefined,finish:async(result:string)=>{
    const patch=await decode(result);
    if(Math.abs(patch.width/patch.height-1)>.025)throw Error('The repair changed the framing. Original preserved.');
    patch.resize({w:size,h:size});
    for(let j=Math.floor(top);j<bottom;j++)for(let i=Math.floor(left);i<right;i++){
      let weight=0;
      for(const [l,t,r,b] of boxes){
        const distance=Math.min(i-l,r-i,j-t,b-j);
        weight=Math.max(weight,Math.min(1,distance/Math.max(1,Math.min(r-l,b-t)*.12)));
      }
      if(!weight)continue;
      const dst=(j*w+i)*4,src=((j-y)*size+i-x)*4;
      for(let c=0;c<3;c++)image.bitmap.data[dst+c]=Math.round(image.bitmap.data[dst+c]*(1-weight)+patch.bitmap.data[src+c]*weight);
    }
    return encode(image);
  }};
}
