const api='https://api.wavespeed.ai/api/v3';
export async function requestMesh(id:string, prompt:string, source:string|undefined, key:string, send:typeof fetch=fetch) {
  if(!key) throw Error('3D generation is unavailable.');
  if(!/^wavespeed-3d:[\w.-]+(?:\/[\w.-]+)+$/.test(id)||id.includes('..')) throw Error('Invalid 3D model.');
  const headers={Authorization:'Bearer '+key};
  let input:{image:string}|{prompt:string};
  if(source){
    if(!source.startsWith('data:image/'))throw Error('Upload a PNG, JPEG or WebP image.');
    const match=/^data:image\/(png|jpeg|webp);base64,/.exec(source);
    if(!match)throw Error('Unsupported photo format.');
    const bytes=Buffer.from(source.slice(match[0].length),'base64');
    if(!bytes.length||bytes.length>12*1024*1024)throw Error('Choose a photo up to 12 MB.');
    const form=new FormData();
    form.append('file',new Blob([new Uint8Array(bytes)],{type:'image/'+match[1]}),'object.'+match[1]);
    const upload=await send(api+'/media/upload/binary',{method:'POST',headers,body:form});
    const image=(await upload.json() as any)?.data?.download_url;
    if(!upload.ok||typeof image!=='string'||!image.startsWith('https://'))throw Error('3D photo upload failed.');
    input={image};
  }else{
    if(!prompt?.trim()||id.includes('image-to-3d'))throw Error('This model needs an image.');
    input={prompt};
  }
  const response=await send(api+'/'+id.slice('wavespeed-3d:'.length),{
    method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(input)
  });
  if(!response.ok)throw Error('3D request failed ('+response.status+').');
  return await response.json() as Record<string,unknown>;
}
export function meshUrl(value:string){
  const url=new URL(value);
  if(url.protocol!=='https:'||!/[.](glb|gltf)$/i.test(url.pathname))throw Error('The provider did not return a GLB or glTF model.');
  return value;
}

import {createHmac,timingSafeEqual} from 'node:crypto';
import type {GenerationReservation} from './creditBilling';
type Ticket={id:string;user:string;reservation?:GenerationReservation;expires?:number};
function signature(body:string,key:string){
  if(!key)throw Error('Missing mesh credentials');
  return createHmac('sha256',key).update('studio-mesh-v1:'+body).digest('base64url');
}
export function meshTicket(data:Ticket,key:string){
  const body=Buffer.from(JSON.stringify({...data,expires:Date.now()+86400000})).toString('base64url');
  return body+'.'+signature(body,key);
}
export function readMeshTicket(value:string,user:string,key:string):Ticket{
  const [body,mac,...extra]=value.split('.');
  const expected=Buffer.from(signature(body,key));
  if(extra.length||!mac||Buffer.byteLength(mac)!==expected.length||!timingSafeEqual(Buffer.from(mac),expected))throw Error('Invalid ticket');
  const ticket=JSON.parse(Buffer.from(body,'base64url').toString()) as Ticket;
  if(ticket.user!==user||!ticket.expires||ticket.expires<Date.now()||!/^[\w-]+$/.test(ticket.id))throw Error('Invalid ticket');
  return ticket;
}
export function meshResult(payload:any):string|null{
  const data=payload?.data;
  if(!data||data.status==='failed'||data.status==='cancelled')throw Error('3D generation failed. Check the source photo and model.');
  for(const url of [...(Array.isArray(data.outputs)?data.outputs:[]),data.output,data.url]){
    if(typeof url==='string')try{return meshUrl(url)}catch{/* Skip thumbnail files. */}
  }
  if(['queued','pending','processing','created'].includes(data.status))return null;
  throw Error('No GLB or glTF file returned by the 3D provider.');
}
