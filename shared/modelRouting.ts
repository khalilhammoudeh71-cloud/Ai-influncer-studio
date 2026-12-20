export interface RoutableModel {
  id:string; name:string; type:string; price:number; provider?:string;
  hasReferenceImage?:boolean; hasEditVariant?:boolean; nsfw?:boolean;
  catalogSource?:string; routingPrice?:number|null;
}

export function displayModelName(name:string) {
  return name.replace(/\s*[([](?:direct|integration|provider|openai|google|wavespeed(?: ai)?|fal(?:\.ai)?|civitai|runware(?: sub-second| ultra-hd| turbo)?|wiro|atlas ?cloud|venice(?: ai)?)[)\]]/gi,'')
    .replace(/\s*(?:·|via\s+|\s+-)\s*(?:wavespeed(?: ai)?|openai|google|fal(?:\.ai)?|runware|wiro|atlas ?cloud|venice(?: ai)?)$/i,'')
    .replace(/^(?:fal-ai|fal\.ai|wavespeed(?: ai)?|runware|wiro|atlas ?cloud)[\s:/-]+/i,'')
    .replace(/^(?:openai|google|bytedance)[\s:/-]+(?=gpt|nano|imagen|veo|seed)/i,'').trim() || name;
}

export function modelKey(model:RoutableModel):string {
  const name=displayModelName(model.name).toLowerCase()
    .replace(/[^a-z0-9.]+/g,' ').trim()
    .replace(/^(?:google )?gemini 3 1 flash image$/, 'nano banana 2')
    .replace(/^(?:google )?gemini 3\.1 flash image$/, 'nano banana 2')
    .replace(/^(?:google )?gemini 3 pro image$/, 'nano banana pro')
    .replace(/^(?:google )?gemini 2\.5 flash image$/, 'nano banana')
    .replace(/^gemini nano banana /,'nano banana ')
    .replace(/^gpt image 2 ([56])\b/,'gpt image 2.$1')
    .replace(/\bv(?=\d)/g,'').replace(/(\d)\.0(?= |$)/g,'$1');
  return [model.type, model.nsfw?'restricted':'standard',name||model.id].join(':');
}

function cost(m:RoutableModel) {
  // Discovery adapters can expose UI estimates even without a real price.
  const price=m.routingPrice!==undefined ? m.routingPrice :
    /^(?:fal(?:-video|-edit)?|atlascloud|atlas|replit):/i.test(m.id) ||
    (m.catalogSource==='live' && /^(runware|wiro(?:-video)?):/.test(m.id)) ? null : m.price;
  return price && price>0 && Number.isFinite(price) ? price : Infinity;
}
function compare(a:RoutableModel,b:RoutableModel) {
  const direct=(m:RoutableModel)=>Number(/^(google|openai):/.test(m.id));
  return cost(a)-cost(b)||direct(b)-direct(a)||a.id.localeCompare(b.id);
}
// Resolve provider preference only among routes compatible with the request.
function preferWaveSpeed<T extends RoutableModel>(models:T[]):T[]{
  const waveKeys=new Set(models.filter(m=>/^wavespeed(?:-\w+)?:/i.test(m.id)
    || /^wavespeed(?: ai)?$/i.test(m.provider||'')).map(modelKey));
  return models.filter(m=>!(/^fal(?:-video|-edit)?:/i.test(m.id)||/^fal(?:\.ai)?$/i.test(m.provider||''))
    || !waveKeys.has(modelKey(m)));
}
export function equivalentRoutes<T extends RoutableModel>(selected:T,models:T[]):T[]{
  const key=modelKey(selected);
  return preferWaveSpeed(models.filter(m=>modelKey(m)===key)).sort(compare);
}
export function generationRoutes<T extends RoutableModel>(selected:T,models:T[],preserveSelectedProvider=false):T[]{
  return preserveSelectedProvider?[selected]:equivalentRoutes(selected,models);
}
export function uniqueModels<T extends RoutableModel>(models:T[]):T[]{
  const groups=new Map<string,T>();
  for(const model of preferWaveSpeed(models)){
    const key=modelKey(model), current=groups.get(key);
    if(!current || compare(model,current)<0) groups.set(key,model);
  }
  return [...groups.values()];
}
export function menuModels<T extends RoutableModel>(models:T[]):T[]{
  return uniqueModels(models).map(m=>({...m,name:displayModelName(m.name)}));
}
