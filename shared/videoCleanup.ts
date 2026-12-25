import type {Section} from './continuity';

// Only prepare footage for explicit obstruction-removal requests. A request
// for background blur or a stylistic edit must keep its original source.
export function requestsCleanup(prompt:string){
  return prompt.split(/[.!?;,\n]|\b(?:and|but)\b/i).some(clause=>{
    if(/\b(?:don['’]t|do not|never|avoid|preserve|keep|retain|without)\b/i.test(clause))return false;
    const action=/\b(?:remove|clear|fix|eliminate|erase|clean up|get rid of)\b/i.exec(clause);
    if(!action)return false;
    const target=clause.slice(action.index+action[0].length).trim().slice(0,100);
    return /\b(?:obstructions?|occlusions?|foreground (?:blur|haze|overlay)|(?:passing|brief|temporary|transient|flashing) blur|blurry (?:foreground|overlay))\b/i.test(target)
      || /^(?:the |this )?blur\b/i.test(target);
  });
}

export function cleanupRanges(prompt:string,sections:Section[]|undefined,length:number){
  if(length<1.1)return [];
  return (sections??[{start:0,end:length}]).filter(s=>requestsCleanup(s.fix||prompt));
}
