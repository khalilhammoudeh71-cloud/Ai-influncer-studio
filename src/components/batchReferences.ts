import {selectIdentityReferences,type IdentityPersona} from '../../shared/personaIdentitySet';

export function batchReferences(persona:IdentityPersona, custom:string[]){
  if(custom.length)return [...new Set(custom)].slice(0,3);
  const primary=selectIdentityReferences(persona);
  const expression=selectIdentityReferences(persona,'smile');
  return [...new Set([...primary.slice(0,1),...expression,...primary].map(ref=>ref.image))].slice(0,3);
}
