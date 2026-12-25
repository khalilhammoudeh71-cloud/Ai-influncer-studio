import {InvalidSwapFrame,matchesSwapRegion} from './swapFraming';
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
type Detection=ReturnType<FaceDetector['detect']>['detections'][number];

export async function findFaces(image:HTMLImageElement|HTMLCanvasElement,record?:(face:Detection)=>void){
  const model=await (detector??=createDetector().catch(error=>{detector=undefined;throw error}));
  const w='naturalWidth' in image?image.naturalWidth:image.width;
  const h='naturalHeight' in image?image.naturalHeight:image.height;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d')!;
  const found:FaceFocus[]=[];
  function scan(x:number,y:number,size:number){
    ctx.drawImage(image,x,y,size,size,0,0,512,512);
    for(const detection of model.detect(canvas).detections){
      const b=detection.boundingBox;
      if(!b)continue;
      const cx=(x+(b.originX+b.width/2)*size/512)/w;
      const cy=(y+(b.originY+b.height/2)*size/512)/h;
      const width=b.width*size/512/w*1.52;
      if(cx<0||cy<0||cx>1||cy>1||width<0.04||width>0.6||width*w>h*0.75)continue;
      if(found.some(f=>Math.hypot(cx-f.x,(cy-f.y)*h/w)<Math.max(f.width,width)*0.35))continue;
      // Restore tile coordinates before computing the original image mask.
      const ratio=size/512;
      record?.({...detection,boundingBox:{...b,originX:x+b.originX*ratio,originY:y+b.originY*ratio,
        width:b.width*ratio,height:b.height*ratio},
        keypoints:detection.keypoints.map(p=>({...p,x:(x+p.x*size)/w,y:(y+p.y*size)/h}))});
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

async function batchDetections(model:FaceDetector,image:HTMLImageElement){
  const faces=model.detect(image).detections.filter(d=>d.boundingBox);
  if(!faces.length)await findFaces(image,face=>faces.push(face));
  return faces;
}

export async function locateFaces(src:string){
  const image=new Image();
  image.crossOrigin='anonymous';
  image.src=src;
  await image.decode();
  return findFaces(image);
}

export async function prepareDonor(src:string,distantOnly=false){
  const image=new Image();
  image.crossOrigin='anonymous';
  image.src=src;
  await image.decode();
  const faces=await findFaces(image);
  if(distantOnly && (faces.length!==1 || faces[0].width>=.26))return src;
  const box=donorCrop(image.naturalWidth,image.naturalHeight,faces);
  if(!box)return src;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=768;
  const ctx=canvas.getContext('2d')!;
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(image,box.left,box.top,box.size,box.size,0,0,768,768);
  return canvas.toDataURL('image/png');
}

// Use the original subject's eyes to orient the blend, even for tilted heads.
export async function batchFace(src:string, softenFeatures=false){
  const image=new Image();
  image.src=src;
  await image.decode();
  const model=await (detector??=createDetector().catch(error=>{detector=undefined;throw error}));
  const {naturalWidth:w,naturalHeight:h}=image;
  const faces=(await batchDetections(model,image))
    .sort((a,b)=>b.boundingBox!.width-a.boundingBox!.width);
  if(!faces.length)throw Error('No clear face found. Use a closer portrait.');
  const box=faces[0].boundingBox!;
  if(faces[1] && faces[1].boundingBox!.width>box.width*.6)throw Error('Use a photo with one main face.');
  const [a,b]=faces[0].keypoints;
  const angle=a&&b?Math.atan2((b.y-a.y)*h,(b.x-a.x)*w):0;
  const cx=box.originX+box.width/2,cy=box.originY+box.height/2;
  // Use a consistent head size for both close portraits and wide photos.
  const side=Math.min(w,h,Math.ceil(Math.max(box.width,box.height)*2.15));
  const ox=Math.max(0,Math.min(w-side,Math.round(cx-side/2)));
  const oy=Math.max(0,Math.min(h-side,Math.round(cy-side/2)));
  const crop=document.createElement('canvas');
  crop.width=crop.height=Math.min(1024,Math.max(640,side));
  const draw=crop.getContext('2d')!;
  draw.imageSmoothingQuality='high';
  draw.drawImage(image,ox,oy,side,side,0,0,crop.width,crop.height);
  // Follow the centre of the visible features on three-quarter faces.
  const nose=faces[0].keypoints[2];
  const shift=nose?Math.max(-.1*box.width,Math.min(.1*box.width,(nose.x*w-cx)*.55)):0;
  const inpaint=()=>{
    const mask=document.createElement('canvas');
    mask.width=mask.height=crop.width;
    const ctx=mask.getContext('2d')!;
    ctx.fillRect(0,0,mask.width,mask.height);
    ctx.globalCompositeOperation='destination-out';
    const scale=mask.width/side;
    ctx.translate((cx+shift-ox)*scale,(cy-oy)*scale);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.ellipse(0,0,box.width*.55*scale,box.height*.65*scale,0,0,Math.PI*2);
    ctx.fill();
    return mask.toDataURL('image/png');
  };
  if(softenFeatures){
    // Reduce competing facial detail while preserving pose and expression.
    const guide=document.createElement('canvas');
    guide.width=guide.height=24;
    guide.getContext('2d')!.drawImage(crop,0,0,24,24);
    draw.save();
    draw.translate((cx-ox)*crop.width/side,(cy-oy)*crop.width/side);
    draw.rotate(angle);
    draw.beginPath();
    draw.ellipse(0,0,box.width*.43*crop.width/side,box.height*.51*crop.width/side,0,0,Math.PI*2);
    draw.clip();
    draw.resetTransform();
    draw.imageSmoothingQuality='low';
    draw.drawImage(guide,0,0,crop.width,crop.height);
    draw.restore();
  }
  const input=crop.toDataURL('image/jpeg',.97);
  // When the original face was only visible in a tile, score the same region
  // in the finished photo instead of searching the entire scene again.
  const scoringCrop=async (src:string)=>{
    if(box.width/Math.max(w,h)>.15)return src;
    const result=new Image();
    result.src=src;
    await result.decode();
    const scale=result.naturalWidth/w;
    draw.drawImage(result,ox*scale,oy*scale,side*scale,side*scale,0,0,crop.width,crop.height);
    return crop.toDataURL('image/png');
  };
  return {input,inpaint,scoringCrop,smallFace:Math.max(box.width,box.height)<100,blend:async (url:string)=>{
    const edit=new Image();
    edit.crossOrigin='anonymous';
    edit.src=url;
    await edit.decode();
    if(Math.abs(edit.naturalWidth/edit.naturalHeight-1)>.04)throw new InvalidSwapFrame('The swap changed framing. Original kept.');
    const replacements=await batchDetections(model,edit);
    const match=replacements.some(({boundingBox:b})=>{
      if(!b)return false;
      return matchesSwapRegion(
        {x:(cx-ox)/side,y:(cy-oy)/side,width:box.width/side},
        {x:(b.originX+b.width/2)/edit.naturalWidth,y:(b.originY+b.height/2)/edit.naturalHeight,width:b.width/edit.naturalWidth}
      );
    });
    if(!match)throw new InvalidSwapFrame('Replacement face missing or misaligned. Original kept.');
    const canvas=document.createElement('canvas');
    // Preserve the rendered facial detail on smaller targets. Limit canvas
    // growth on phones and retain the original aspect ratio.
    const scale=Math.max(1,Math.min(3,edit.naturalWidth/side,1536/Math.max(w,h)));
    canvas.width=Math.round(w*scale);
    canvas.height=Math.round(h*scale);
    const ctx=canvas.getContext('2d')!;
    ctx.scale(canvas.width/w,canvas.height/h);
    ctx.imageSmoothingQuality='high';
    ctx.drawImage(edit,ox,oy,side,side);
    ctx.globalCompositeOperation='destination-in';
    ctx.save();
    ctx.translate(cx+shift,cy);
    ctx.rotate(angle);
    // Retain the reconstructed cheeks and chin on guided swaps.
    // Feather the larger perimeter into the original hair and neck.
    if(softenFeatures)ctx.scale(box.width*.65,box.height*.78);
    else ctx.scale(box.width*.55,box.height*.65);
    const feather=ctx.createRadialGradient(0,0,0,0,0,1);
    feather.addColorStop(0,'black');
    feather.addColorStop(softenFeatures ? .70 : .74,'black');
    feather.addColorStop(1,'transparent');
    ctx.fillStyle=feather;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
    ctx.globalCompositeOperation='destination-over';
    ctx.drawImage(image,0,0);
    return canvas.toDataURL('image/png');
  }};
}

// Put the donor's overall proportions and fine facial detail in one reference
// slot so supported editors still receive exactly one target and one donor.
export async function donorSheet(sources:string[]){
  const panel=640;
  const urls=[...new Set(sources)].slice(0,3);
  if(!urls.length)throw Error('Choose a donor portrait.');
  const canvas=document.createElement('canvas');
  canvas.width=panel*Math.max(2,urls.length);
  canvas.height=panel;
  const ctx=canvas.getContext('2d')!;
  ctx.imageSmoothingQuality='high';
  const model=await (detector??=createDetector().catch(error=>{detector=undefined;throw error}));
  for(const [i,url] of urls.entries()){
    const image=new Image();
    image.crossOrigin='anonymous';
    image.src=url;
    await image.decode();
    const faces=await batchDetections(model,image);
    const box=faces[0]?.boundingBox;
    if(faces.length!==1||!box)throw Error('Use one clearly visible face in reference '+(i+1)+'.');
    const draw=(slot:number,padding:number)=>{
      const side=Math.min(image.naturalWidth,image.naturalHeight,Math.max(box.width,box.height)*padding);
      const x=Math.max(0,Math.min(image.naturalWidth-side,box.originX+(box.width-side)/2));
      const y=Math.max(0,Math.min(image.naturalHeight-side,box.originY+(box.height-side)/2));
      ctx.drawImage(image,x,y,side,side,slot*panel,0,panel,panel);
    };
    draw(i,i===0?1.82:1.38);
    if(urls.length===1)draw(1,1.18);
  }
  return canvas.toDataURL('image/jpeg',.96);
}
