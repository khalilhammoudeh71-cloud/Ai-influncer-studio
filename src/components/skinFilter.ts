import {FilesetResolver,ImageSegmenter} from '@mediapipe/tasks-vision';
import {skinWeights,soften} from './videoSkinFilter';
import type {SkinArea} from './photoEdits';

export async function createFilter(area:SkinArea,strength:number,photo?: "skin" | "portrait"){
  const model=await ImageSegmenter.createFromOptions(await FilesetResolver.forVisionTasks('/skin/runtime'),{
    baseOptions:{modelAssetPath:'/skin/selfie.tflite',delegate:'CPU'},runningMode:'VIDEO',
    outputCategoryMask:false,outputConfidenceMasks:true
  });
  const labels=model.getLabels();
  const face=labels.indexOf('face-skin'),body=labels.indexOf('body-skin');
  if(face<0||body<0){model.close();throw Error('Skin model did not load correctly.')}
  const make=()=>document.createElement('canvas').getContext('2d',{willReadFrequently:true})!;
  const original=make(),small=make(),blur=make();
  const size=(ctx:CanvasRenderingContext2D,w:number,h:number)=>{
    if(ctx.canvas.width!==w||ctx.canvas.height!==h){ctx.canvas.width=w;ctx.canvas.height=h}
  };
  let previous:Float32Array|undefined,last=-1;
  let detected=false;
  function process(w:number,h:number,stamp:number,draw:(ctx:CanvasRenderingContext2D)=>void,highlight=false){
    size(original,w,h);size(blur,w,h);draw(original);
    const ratio=384/Math.max(w,h),mw=Math.max(1,Math.round(w*ratio)),mh=Math.max(1,Math.round(h*ratio));
    size(small,mw,mh);small.drawImage(original.canvas,0,0,mw,mh);
    last=Math.max(last+1,Math.round(stamp*1000));
    const result=model.segmentForVideo(small.canvas,last);
    try{
      const masks=result.confidenceMasks;
      if(!masks?.[body]||!masks[face])throw Error('Could not read skin masks.');
      previous=skinWeights(masks[face].getAsFloat32Array(),masks[body].getAsFloat32Array(),area,previous);
      blur.clearRect(0,0,w,h);
      if(typeof blur.filter==='string'){
        blur.filter='blur('+Math.max(1,Math.min(w,h)/300)+'px)';
        blur.drawImage(original.canvas,0,0);
      }else{
        blur.drawImage(small.canvas,0,0,w,h);
      }
      const frame=original.getImageData(0,0,w,h);
      const coverage=soften(frame.data,blur.getImageData(0,0,w,h).data,w,h,previous,masks[body].width,masks[body].height,strength,highlight,photo);
      if(coverage>.0005)detected=true;
      original.putImageData(frame,0,0);
      return original.canvas;
    }finally{result.close()}
  }
  return {process,close:()=>model.close(),detected:()=>detected};
}

export async function retouchPhoto(url:string,area:SkinArea,strength:number,portrait=false){
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.src = url;
  try {
    await image.decode();
  } catch {
    throw Error('Cannot read this photo on device. Try uploading the original file.');
  }
  const filter = await createFilter(area,strength,portrait ? "portrait" : "skin");
  try {
    const canvas = filter.process(image.naturalWidth,image.naturalHeight,0,ctx=>ctx.drawImage(image,0,0));
    if (!filter.detected()) throw Error('No skin detected in this area. Try another selection.');
    const result = canvas.toDataURL('image/png');
    if (result === 'data:,') throw Error('This image is too large for this device. Try a smaller photo.');
    return result;
  } finally {
    filter.close();
  }
}
