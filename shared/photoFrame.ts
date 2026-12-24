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
    : (level==='lean'?'Subtly clarify the existing muscle contours.':level==='athletic'?'Make the existing musculature visibly more defined than the input, even on an already athletic subject. Preserve existing definition and size. Strengthen the natural transitions between deltoids, biceps and triceps and gently clarify visible torso contours under the existing light. Do not smooth away definition or redraw skin.':'Build a stronger muscular silhouette within realistic anatomy.');
  return change+' Preserve natural resting posture, soft skin texture and the original veins. Avoid prominent veins, striations, exaggerated bulk and harsh shadows. Keep face, hands, clothing, pose, lighting, perspective and background identical. Preserve the exact framing and any solid padding. No zoom or reframing.';
}

export const fillId='wavespeed-edit:wavespeed-ai/flux-fill-dev';

export function tattooDirection(description:string, placement:string){
  const side = placement === 'Left Arm' || placement === 'Right Arm'
    ? " Use the subject's own anatomical side. On a front-facing subject their " +
      (placement === 'Left Arm' ? 'left arm is on viewer right.' : 'right arm is on viewer left.')
    : '';
  return 'Add one realistic tattoo on exposed skin at the subject’s '+placement+'.'+side+
    ' Design: '+description.trim()+'. Follow the local skin curvature, light and texture. Keep the entire design inside the skin boundary. Preserve every other detail including face, expression, pose, skin texture, clothes, background, exact crop and any solid padding.';
}
