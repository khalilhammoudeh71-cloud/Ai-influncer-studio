import { FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision';
import { clamp } from './frameSelection';

function context(w:number,h:number) {
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d',{willReadFrequently:true})!;
  ctx.imageSmoothingQuality='high';
  return ctx;
}
const luma=(d:Uint8ClampedArray,i:number)=>(d[i]*54+d[i+1]*183+d[i+2]*19)/256;

export async function frameEnhancer() {
  const segmenter=await ImageSegmenter.createFromOptions(await FilesetResolver.forVisionTasks('/skin/runtime'),{
    baseOptions:{modelAssetPath:'/skin/selfie.tflite',delegate:'CPU'},
    outputConfidenceMasks:true,outputCategoryMask:false,
  });
  const face=segmenter.getLabels().indexOf('face-skin');
  const body=segmenter.getLabels().indexOf('body-skin');
  if(face<0||body<0){segmenter.close();throw Error('Skin detection is unavailable.');}
  const small=context(1,1), mask=context(1,1), fullMask=context(1,1);
  const fine=context(1,1), broad=context(1,1), scale=context(1,1);
  function apply(ctx:CanvasRenderingContext2D) {
    const {width:w,height:h}=ctx.canvas;
    const ratio=384/Math.max(w,h);
    const sw=Math.round(ratio*w),sh=Math.round(ratio*h);
    small.canvas.width=sw;small.canvas.height=sh;
    small.drawImage(ctx.canvas,0,0,sw,sh);
    const result=segmenter.segment(small.canvas);
    try {
      const masks=result.confidenceMasks!;
      const {width:mw,height:mh}=masks[face];
      const f=masks[face].getAsFloat32Array(),b=masks[body].getAsFloat32Array();
      mask.canvas.width=mw;mask.canvas.height=mh;
      const data=mask.createImageData(mw,mh);
      const pixels=small.getImageData(0,0,sw,sh).data;
      let sum=0,mass=0;
      for(let y=0,i=0;y<mh;y++) for(let x=0;x<mw;x++,i++) {
        const a=clamp(f[i]),s=clamp(b[i]+a);
        data.data[4*i]=255*a;data.data[4*i+1]=255*s;data.data[4*i+3]=255;
        sum+=a*luma(pixels,(Math.floor(y*sh/mh)*sw+Math.floor(x*sw/mw))*4);
        mass+=a;
      }
      mask.putImageData(data,0,0);
      fullMask.canvas.width=w;fullMask.canvas.height=h;
      fullMask.drawImage(mask.canvas,0,0,w,h);
      const weights=fullMask.getImageData(0,0,w,h).data;
      const lighting=mass>mw*mh*.001?clamp((133-sum/mass)*.28,-12,19):0;
      // Two spatial bands separate actual detail from broader shadow correction.
      function lowPass(dest:CanvasRenderingContext2D,factor:number) {
        scale.canvas.width=Math.ceil(w/factor);scale.canvas.height=Math.ceil(h/factor);
        scale.imageSmoothingQuality='high';
        scale.drawImage(ctx.canvas,0,0,scale.canvas.width,scale.canvas.height);
        dest.canvas.width=w;dest.canvas.height=h;
        dest.drawImage(scale.canvas,0,0,w,h);
        return dest.getImageData(0,0,w,h).data;
      }
      const soft=lowPass(fine,3),wide=lowPass(broad,22);
      const frame=ctx.getImageData(0,0,w,h), d=frame.data;
      for(let i=0;i<d.length;i+=4){
        const y=luma(d,i),neighborhood=luma(soft,i),local=luma(wide,i);
        const skin=weights[i+1]/255,facial=weights[i]/255;
        const high=y-neighborhood;
        const detail=clamp(high*(.42+.17*skin)*clamp((Math.abs(high)-1)/4),-7,7);
        const shape=clamp((neighborhood-local)*.14,-4,4);
        const shoulder=clamp(Math.min(y/38,(255-y)/38));
        const fill=lighting*(facial+.44*(skin-facial))+(124-local)*(.023+.045*skin);
        const delta=(detail+shape+fill)*shoulder;
        // Suppress chroma speckle on skin while preserving luminance detail and edges.
        const denoise=skin*.2*clamp(1-Math.abs(high)/12);
        for(let c=0;c<3;c++) d[i+c]+=delta+(soft[i+c]-d[i+c]+high)*denoise;
      }
      ctx.putImageData(frame,0,0);
    } finally {result.close();}
  }
  return {apply,close:()=>segmenter.close()};
}
