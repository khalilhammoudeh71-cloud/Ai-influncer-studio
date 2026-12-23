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
