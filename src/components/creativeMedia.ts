export const directions = {
  pose:'Use only the body pose, joint positions and weight distribution of image two. Preserve the person, face, clothing and setting from image one. Fit the full pose in frame. Leave hands empty unless image one already contains props. Do not copy objects held in image two. Relax the fingers naturally while preserving arm positions.',
  scene:'Keep the face, hair, proportions, outfit and jewelry from image 1. Reproduce image 2 edge to edge, with the exact camera position, field of view, architecture, furniture, decor and lighting. Remove existing people from the room. Follow the requested pose and placement even when they differ from image 1. Otherwise retain the original pose. Match the scale of a real adult to nearby furniture at the same depth. A seated person rests on the cushion with natural contact shadows and feet on the floor. A standing person belongs beside the specified object at its depth, never enlarged in the foreground. Keep the whole person visible where the room permits. Do not import props or clothing from the room.',
  closet:'Dress the person from image one in the outfit from image two. Match fabric, fit, patterns and accessories. Preserve face, proportions and setting.',
  expression:'Change only facial expression in image one. Preserve identity, age, hairstyle, background and pose.',
  repair:'Edit this square detail crop in place. Keep the exact camera, scale, alignment, and any padding. Correct only the specified visual defects. Preserve all other details, anatomy, identity, texture, composition and lighting.',
  product:'Show the person from image one holding the exact product from image two naturally. Preserve identity, packaging, label, shape and color. Keep the label readable.'
};
export function frame(source:CanvasImageSource,w:number,h:number,max=1024){
  if(!w||!h) throw Error('No readable picture found.');
  const c=document.createElement('canvas'),scale=Math.min(1,max/Math.max(w,h));
  c.width=Math.max(1,Math.round(w*scale));c.height=Math.max(1,Math.round(h*scale));
  c.getContext('2d')!.drawImage(source,0,0,c.width,c.height);
  return c.toDataURL('image/jpeg',.89);
}
export async function photo(src:string,max=1024){
  const img=new Image();img.crossOrigin='anonymous';img.src=src;
  await img.decode();
  return frame(img,img.naturalWidth,img.naturalHeight,max);
}
export async function readMedia(file:File,max=1024){
  const url=URL.createObjectURL(file);
  try{
    if(!file.type.startsWith('video/'))return [await photo(url,max)];
    const v=document.createElement('video');v.muted=true;v.playsInline=true;
    const wait=(event:'loadedmetadata'|'seeked')=>new Promise<void>((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Video timed out. Try an MP4.')),15000);
      v.addEventListener(event,()=>{clearTimeout(timer);resolve()},{once:true});
      v.onerror=()=>{clearTimeout(timer);reject(Error('Cannot read this video. Try an MP4.'))};
    });
    const loaded=wait('loadedmetadata');v.src=url;await loaded;
    const frames:string[]=[];
    for(const at of [.05,.5,.95]){
      const ready=wait('seeked');v.currentTime=v.duration*at;await ready;
      frames.push(frame(v,v.videoWidth,v.videoHeight,max));
    }
    return frames;
  }finally{URL.revokeObjectURL(url)}
}

export async function renderSequence(prompts:string[],prior:string[],stopped:()=>boolean,
  render:(index:number,anchor?:string)=>Promise<string>,publish:(urls:string[])=>void){
  const done=prior.slice();
  for(let i=done.length;i<prompts.length&&!stopped();i++){
    done.push(await render(i,done[0]));
    publish(done.slice());
  }
  return done;
}
