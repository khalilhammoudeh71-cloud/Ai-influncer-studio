export type Quality='economy'|'balanced'|'premium';
export type Mode={adult:boolean;quality:Quality};
export const defaults:Mode={adult:false,quality:'balanced'};
export const banana='google:nano-banana-3';
export const seed='wavespeed:bytedance/seedream-v5.5';
export const seedEdit='wavespeed-edit:bytedance/seedream-v5.5/edit';
const flare='openai:gpt-image-2.6-flare', detail='openai:gpt-image-2.6-sunburst';
const fast='openai:gpt-image-2.5-flare', quality='openai:gpt-image-2.5-sunburst';
export const profiles={
  precision:'skin-enhancer expression repair retake inpaint beautify ink morph muscle product-studio',
  reference:'pose scene shoot teleport places day group-photoshoot story',
  general:'headshot hair time batch-edit',
  specialist:'closet camera-angles bg-remover canvas upscaler 3d-studio face-swap batch-face-swap virtual-tryon talk voice motion lip-sync call-reel conversation video-portraits video-repair video-retake video-edit extend-video join',
  analysis:'identity continuity',
  planning:'look carousel-creator viral-hooks ab-tester platform-adapter repurpose-studio comment-intelligence collab-engine brand-deal media-kit avatar-profiler dream-collab',
  local:'video-skin notes frame crop quote'
};
export function profile(tool:string){
  return Object.entries(profiles).find(([,ids])=>ids.split(' ').includes(tool))?.[0];
}
export function candidates(tool:string,mode:Mode,edit=true,mask=false){
  const kind=tool==='worn-garment'?'general':['product-only','face-reference'].includes(tool)?'reference':profile(tool);
  if(kind&&['specialist','analysis','planning','local'].includes(kind))return [];
  if(mask)return [detail,quality,flare,fast];
  if(mode.adult)return edit?[seedEdit]:[seed,seed+'/text-to-image'];
  if(mode.quality==='premium'||(mode.quality==='balanced'&&kind==='precision'))return [detail,quality,flare,fast,banana];
  if(mode.quality==='economy')return [banana,fast,flare,quality,detail];
  if(kind==='reference')return [banana,detail,quality,flare,fast];
  return [flare,quality,banana,detail,fast];
}
export function automatic(tool:string,mode:Mode,edit=true,models?:readonly {id:string}[],mask=false){
  const ids=candidates(tool,mode,edit,mask);
  return ids.find(id=>!models||models.some(m=>m.id===id))||'';
}
export function routeLabel(id:string){
  if(id===banana)return 'Nano Banana 3';
  if(id.includes('seedream-v5.5'))return 'Seedream 5.5';
  return id.replace('openai:gpt-image-','GPT Image ').replace('-flare',' Flare').replace('-sunburst',' Sunburst');
}

// Limit automatic video choices to general video editors. Dedicated effects
// and replacement models can require other inputs or alter unintended regions.
export function videoEditor<T extends {id:string;price?:number}>(models:T[],mode:Mode){
  const compatible=models.filter(m=>m.id.startsWith('wavespeed-v2v:')&&
    /seedance|wan[-.\d]+.*edit|kling.*edit|aleph/.test(m.id)&&
    !/swap|extend|upscal|lip-sync|motion-control|avatar/.test(m.id));
  const rank=(id:string)=>mode.adult?
    (/wan-3/.test(id)?0:/seedance/.test(id)?1:2):
    (/seedance-2.5/.test(id)?0:/wan-3/.test(id)?1:2);
  return compatible.sort((a,b)=>(mode.quality==='economy'?0:rank(a.id)-rank(b.id))||
    ((a.price||Infinity)-(b.price||Infinity))||a.id.localeCompare(b.id))[0];
}

// Direct GPT edits have fixed output sizes. Preserve the native aspect-ratio
// route for wide and tall Balanced group photos.
export function groupPhotoModel(mode:Mode,aspectRatio:string){
  if(!mode.adult && mode.quality==='balanced' && aspectRatio==='1:1')return flare;
  return automatic('group-photoshoot',mode);
}
