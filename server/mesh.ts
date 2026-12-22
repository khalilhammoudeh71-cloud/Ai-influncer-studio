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
