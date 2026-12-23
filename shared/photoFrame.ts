export type FaceFocus = {kind:'face';x:number;y:number;width:number};
export type PhotoFrame = {kind:'repair';boxes:import('./repair').RepairBox[]} | {kind:'body'} | {kind:'extend'; directions:string[]; zoom:number};
export const upscaleId = 'wavespeed-upscale:wavespeed-ai/image-upscaler';

export function framePlan(width:number,height:number,frame:PhotoFrame) {
  const dirs = frame.kind==='extend' ? frame.directions : [];
  const zoom = frame.kind==='extend' && dirs.includes('zoom') ? Math.max(10, Math.min(200,frame.zoom))/200 : 0;
  const margin=(edge:string)=>zoom || (dirs.includes(edge) ? 0.5 : 0);
  const left=Math.round(width*margin('left')), top=Math.round(height*margin('up'));
  const w=width+left+Math.round(width*margin('right')), h=height+top+Math.round(height*margin('down'));
  const size=Math.max(w,h), x=Math.floor((size-w)/2), y=Math.floor((size-h)/2);
  return {w,h,x,y,size,left,top};
}

export function bodyDirection(kind:'morph'|'muscle',value:number,level:string){
  const change=kind==='morph'
    ? 'Make the silhouette '+(Math.abs(value)<=25?'subtly':Math.abs(value)<=60?'moderately':'noticeably')+' '+(value<0?'slimmer':'fuller')+' with proportional contours and realistic fabric drape.'
    : (level==='lean'?'Subtly clarify the existing muscle contours.':level==='athletic'?'Give the subject natural athletic tone. Keep muscle size nearly unchanged and softly define existing shoulders and arms.':'Build a stronger muscular silhouette within realistic anatomy.');
  return change+' Preserve natural resting posture, soft skin texture and the original veins. Avoid prominent veins, striations, exaggerated bulk and harsh shadows. Keep face, hands, clothing, pose, lighting, perspective and background identical. Preserve the exact framing and any solid padding. No zoom or reframing.';
}

export const fillId='wavespeed-edit:wavespeed-ai/flux-fill-dev';
