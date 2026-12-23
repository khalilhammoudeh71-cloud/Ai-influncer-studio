import {landmarks,faceTransform} from './alignFace';

function channels(ctx:CanvasRenderingContext2D,size:number,bgr=false){
  const data=ctx.getImageData(0,0,size,size).data;
  const plane=size*size,input=new Float32Array(plane*3);
  for(let i=0;i<plane;i++)for(let c=0;c<3;c++)input[plane*c+i]=data[i*4+(bgr?2-c:c)];
  return input;
}

async function load(){
  const base='/likeness/';
  const moduleUrl=base+'ort.wasm.min.mjs';
  const ort=await import(/* @vite-ignore */ moduleUrl);
  ort.env.wasm.numThreads=1;
  ort.env.wasm.wasmPaths=new URL(base,location.origin).href;
  const detector=await ort.InferenceSession.create(base+'face_detection_yunet_2023mar.onnx',{executionProviders:['wasm']});
  const session=await ort.InferenceSession.create(base+'face_recognition_sface_2021dec.onnx',{executionProviders:['wasm']});
  return async (src:string)=>{
    const image=new Image();
    image.crossOrigin='anonymous';
    image.src=src;
    await image.decode();
    const size=640,scale=size/Math.max(image.naturalWidth,image.naturalHeight);
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=size;
    const ctx=canvas.getContext('2d')!;
    ctx.drawImage(image,0,0,image.naturalWidth*scale,image.naturalHeight*scale);
    const input=new ort.Tensor('float32',channels(ctx,size,true),[1,3,size,size]);
    const points=landmarks(await detector.run({[detector.inputNames[0]]:input}),size);
    const aligned=document.createElement('canvas');
    aligned.width=aligned.height=112;
    const dest=aligned.getContext('2d')!;
    dest.setTransform(...faceTransform(points));
    dest.drawImage(canvas,0,0);
    const tensor=new ort.Tensor('float32',channels(dest,112),[1,3,112,112]);
    const result=await session.run({[session.inputNames[0]]:tensor});
    const values:Float32Array=result[session.outputNames[0]].data;
    const length=Math.hypot(...values);
    if(!Number.isFinite(length)||!length)throw Error('Invalid face descriptor.');
    return values.map(x=>x/length);
  };
}
let runtime:ReturnType<typeof load>|undefined;
export async function localLikeness(sources:string[]){
  const embed=await (runtime??=load().catch(error=>{runtime=undefined;throw error}));
  const refs:Float32Array[]=[];
  for(const src of sources)refs.push(await embed(src));
  return async (image:string)=>{
    const candidate=await embed(image);
    return refs.reduce((sum,ref)=>sum+ref.reduce((dot,x,i)=>dot+x*candidate[i],0),0)/refs.length;
  };
}
