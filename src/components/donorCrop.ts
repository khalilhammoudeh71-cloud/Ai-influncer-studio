import type {FaceFocus} from '../../shared/photoFrame';

export function donorCrop(w:number,h:number,faces:FaceFocus[]){
  if(faces.length!==1)return;
  const {x,y,width}=faces[0];
  const size=Math.round(width*w*1.45);
  // Avoid enlarging very small detections or cutting off a tightly framed portrait.
  if(size<128||size>=Math.min(w,h)*.95)return;
  const left=Math.max(0,Math.min(w-size,Math.round(x*w-size/2)));
  const top=Math.max(0,Math.min(h-size,Math.round(y*h-size/2)));
  return {left,top,size};
}

export async function portraitReference(src:string,prepare:(src:string)=>Promise<string>,timeout=6000){
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
    return await Promise.race([
      prepare(src),
      new Promise<string>(resolve=>{timer=setTimeout(()=>resolve(src),timeout)}),
    ]);
  }catch{
    // A cross-origin photo may still be usable by the server.
    return src;
  }finally{
    clearTimeout(timer);
  }
}
