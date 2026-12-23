import {donorCrop} from './donorCrop';
import {FaceDetector,FilesetResolver} from '@mediapipe/tasks-vision';
import type {FaceFocus} from '../../shared/photoFrame';

async function createDetector(){
  return FaceDetector.createFromOptions(await FilesetResolver.forVisionTasks('/skin/runtime'),{
    baseOptions:{modelAssetPath:'/skin/face.tflite',delegate:'CPU'},
    minDetectionConfidence:0.78,
  });
}
let detector:ReturnType<typeof createDetector>|undefined;

// The short-range detector misses distant faces. Scan overlapping square tiles
// in original image coordinates, then merge repeated views of the same face.
export async function findFaces(image:HTMLImageElement){
  const model=await (detector??=createDetector().catch(error=>{detector=undefined;throw error}));
  const w=image.naturalWidth,h=image.naturalHeight;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d')!;
  const found:FaceFocus[]=[];
  function scan(x:number,y:number,size:number){
    ctx.drawImage(image,x,y,size,size,0,0,512,512);
    for(const {boundingBox:b} of model.detect(canvas).detections){
      if(!b)continue;
      const cx=(x+(b.originX+b.width/2)*size/512)/w;
      const cy=(y+(b.originY+b.height/2)*size/512)/h;
      const width=b.width*size/512/w*1.52;
      if(cx<0||cy<0||cx>1||cy>1||width<0.04||width>0.6||width*w>h*0.75)continue;
      if(found.some(f=>Math.hypot(cx-f.x,(cy-f.y)*h/w)<Math.max(f.width,width)*0.35))continue;
      found.push({kind:'face',x:cx,y:cy,width});
    }
  }
  const side=Math.min(w,h);
  if(!side||Math.max(w,h)>side*3)return [];
  for(const size of [side,side/2]){
    const cols=Math.ceil((w-size)/(size*0.6)),rows=Math.ceil((h-size)/(size*0.6));
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      scan(i*(w-size)/(cols||1),j*(h-size)/(rows||1),size);
    }
  }
  return found.sort((a,b)=>a.x-b.x);
}

export async function locateFaces(src:string){
  const image=new Image();
  image.crossOrigin='anonymous';
  image.src=src;
  await image.decode();
  return findFaces(image);
}

export async function prepareDonor(src:string){
  const image=new Image();
  image.crossOrigin='anonymous';
  image.src=src;
  await image.decode();
  const box=donorCrop(image.naturalWidth,image.naturalHeight,await findFaces(image));
  if(!box)return src;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=768;
  const ctx=canvas.getContext('2d')!;
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(image,box.left,box.top,box.size,box.size,0,0,768,768);
  return canvas.toDataURL('image/png');
}

// Use the original subject's eyes to orient the blend, even for tilted heads.
export async function batchFace(src:string){
  const image=new Image();
  image.src=src;
  await image.decode();
  const model=await (detector??=createDetector().catch(error=>{detector=undefined;throw error}));
  const {naturalWidth:w,naturalHeight:h}=image;
  const faces=model.detect(image).detections.filter(d=>d.boundingBox)
    .sort((a,b)=>b.boundingBox!.width-a.boundingBox!.width);
  if(!faces.length)throw Error('No clear face found. Use a closer portrait.');
  const box=faces[0].boundingBox!;
  if(faces[1] && faces[1].boundingBox!.width>box.width*.6)throw Error('Use a photo with one main face.');
  const [a,b]=faces[0].keypoints;
  const angle=a&&b?Math.atan2((b.y-a.y)*h,(b.x-a.x)*w):0;
  const cx=box.originX+box.width/2,cy=box.originY+box.height/2;
  return async (url:string)=>{
    const edit=new Image();
    edit.crossOrigin='anonymous';
    edit.src=url;
    await edit.decode();
    if(Math.abs(edit.naturalWidth*h/(edit.naturalHeight*w)-1)>.04)throw Error('The swap changed framing. Original kept.');
    const canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d')!;
    // Reuse fine texture from the same exposure, excluding strong feature edges.
    const left=Math.max(0,Math.floor(cx-box.width)),top=Math.max(0,Math.floor(cy-box.height));
    const width=Math.min(w-left,Math.ceil(box.width*2)),height=Math.min(h-top,Math.ceil(box.height*2));
    ctx.drawImage(image,0,0);
    const source=ctx.getImageData(left,top,width,height).data;
    ctx.clearRect(0,0,w,h);
    ctx.drawImage(edit,0,0,w,h);
    const patch=ctx.getImageData(left,top,width,height);
    const stride=width*4;
    for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){
      const k=y*stride+x*4;
      const difference=source[k+1]-patch.data[k+1];
      const detail=source[k+1]-(source[k-3]+source[k+5]+source[k-stride+1]+source[k+stride+1])/4;
      const texture=detail*.85/(1+(detail/12)**4)/(1+(difference/42)**4);
      for(let i=k;i<k+3;i++)patch.data[i]+=texture+(source[i]-patch.data[i])*.12;
    }
    ctx.putImageData(patch,left,top);
    ctx.globalCompositeOperation='destination-in';
    ctx.save();
    ctx.translate(cx,cy);
    ctx.rotate(angle);
    ctx.scale(box.width*.51,box.height*.62);
    const feather=ctx.createRadialGradient(0,0,0,0,0,1);
    feather.addColorStop(0,'black');
    feather.addColorStop(.70,'black');
    feather.addColorStop(1,'transparent');
    ctx.fillStyle=feather;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
    ctx.globalCompositeOperation='destination-over';
    ctx.drawImage(image,0,0);
    return canvas.toDataURL('image/png');
  };
}
