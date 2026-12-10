import type { IdentityReference } from './personaIdentitySet';

export const REFERENCE_ANGLES = [
  {id:'front',label:'Front face',horizontal:1,view:'front',cue:'a straight-on, front-facing portrait'},
  {id:'three-quarter-left',label:'Three-quarter left',horizontal:8,view:'three-quarter',cue:'a three-quarter portrait showing the left side of the face'},
  {id:'three-quarter-right',label:'Three-quarter right',horizontal:2,view:'three-quarter',cue:'a three-quarter portrait showing the right side of the face'},
  {id:'profile-left',label:'Left profile',horizontal:7,view:'profile',cue:'a full left-side profile portrait'},
  {id:'profile-right',label:'Right profile',horizontal:3,view:'profile',cue:'a full right-side profile portrait'},
] as const;
export type ReferenceAngle = typeof REFERENCE_ANGLES[number]['id'];
export type ReferenceAngleRequest = {imageBase64:string;modelId:string;horizontalAngle:number;verticalAngle:number;distance:number;prompt:string};

export async function renderReferenceAngle(source:string,angle:ReferenceAngle,render:(request:ReferenceAngleRequest)=>Promise<{imageUrl?:string}>):Promise<IdentityReference> {
  const target=REFERENCE_ANGLES.find(item=>item.id===angle);
  if(!target)throw new Error('Choose a camera angle.');
  const result=await render({imageBase64:source,modelId:'angle-qwen-multiple-2509',horizontalAngle:target.horizontal,verticalAngle:2,distance:0,
    prompt:`Render the person in the reference photo as ${target.cue}, camera at eye level. Change only the camera viewpoint and necessary head orientation. Preserve the same facial features, proportions, hair, clothing, expression, lighting and setting. Keep the entire face visible with natural skin detail. One photorealistic photo, no text, no collage.`});
  if(!result.imageUrl || result.imageUrl===source)throw new Error('The renderer did not return a new preview. Try rendering again.');
  return {image:result.imageUrl,view:target.view,approved:false};
}

export async function approveRenderedReference(candidate:IdentityReference,review:()=>Promise<{status:string;reasons?:string[]}>):Promise<IdentityReference> {
  const result=await review();
  if(result.status!=='passed')throw new Error(result.reasons?.join(' ') || 'This preview did not pass the identity check. Try another render.');
  return {...candidate,approved:true};
}
