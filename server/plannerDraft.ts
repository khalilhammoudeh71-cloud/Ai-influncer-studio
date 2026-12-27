export function parsePlannerDraft(raw:string,kind:'week'|'post') {
  const value=JSON.parse(raw);
  const valid=(item:any,fields:string[])=>fields.every(k=>typeof item?.[k]==='string' && item[k].trim());
  if(kind==='week'){
    if(!Array.isArray(value)||value.length!==7||!value.every(p=>valid(p,['type','hook','angle','cta']))) throw Error('Incomplete weekly plan');
    return value.map(({type,hook,angle,cta},i)=>({day:i+1,type,hook,angle,cta}));
  }
  if(!valid(value,['caption','imagePrompt','videoScript'])) throw Error('Incomplete post');
  return {caption:value.caption,imagePrompt:value.imagePrompt,videoScript:value.videoScript};
}
