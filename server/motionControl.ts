const fal = 'https://queue.fal.run/fal-ai/kling-video';
const wave = 'https://api.wavespeed.ai/api/v3';
const models = {
  '3.0': {fal:'fal-ai/kling-video/v3/standard/motion-control', wave:'kwaivgi/kling-v3.0-std/motion-control'},
  '2.6': {fal:'fal-ai/kling-video/v2.6/standard/motion-control', wave:'kwaivgi/kling-v2.6-std/motion-control'},
};
const settings = {
  character_orientation: 'video',
  prompt: 'Preserve the exact facial identity, hair, clothing and setting of the portrait. Match the reference gestures, hand positions, expressions and timing precisely. Both hands belong to the subject and stay at the same depth relative to the body as in the reference. Keep the foreground clear and unobstructed, with natural fingers and sharp facial features. No extra limbs, objects passing in front of the lens, focus shifts or foreground blur.',
  keep_original_sound: true,
};
type Keys = {fal?: string; wave?: string};

async function upload(source:string, key:string, provider:'fal'|'wave') {
  if (source.startsWith('https://')) return source;
  const match = /^data:(image\/(?:jpeg|png|webp)|video\/(?:mp4|quicktime));base64,/.exec(source);
  if (!match) throw Error('Use a JPEG, PNG or WebP portrait and an MP4 or MOV clip.');
  const mime = match[1];
  const name = 'reference.' + (mime==='video/quicktime'?'mov':mime.split('/')[1]);
  const bytes = new Uint8Array(Buffer.from(source.slice(match[0].length),'base64'));
  if (!bytes.length) throw Error('Empty motion reference.');
  const body = new Blob([bytes], {type:mime});
  if (provider==='wave') {
    const form = new FormData();
    form.append('file',body,name);
    const response = await fetch(wave+'/media/upload/binary',{method:'POST',headers:{Authorization:'Bearer '+key},body:form});
    const url = (await response.json()).data?.download_url;
    if (!response.ok || !url?.startsWith('https://')) throw Error('WaveSpeed upload failed.');
    return url;
  }
  const init = await fetch('https://rest.alpha.fal.ai/storage/upload/initiate?storage_type=fal-cdn-v3',{
    method:'POST',headers:{Authorization:'Key '+key,'Content-Type':'application/json'},
    body:JSON.stringify({content_type:mime,file_name:name}),
  });
  if (!init.ok) throw Error('fal upload unavailable.');
  const {upload_url,file_url} = await init.json();
  const put = await fetch(upload_url,{method:'PUT',headers:{'Content-Type':mime},body});
  if (!put.ok || !file_url?.startsWith('https://')) throw Error('fal upload failed.');
  return file_url;
}

export async function motionControl(image:string,video:string,keys:Keys,version:keyof typeof models='3.0'){
  const model=models[version];
  if(!video || !/^(https:\/\/[^\s]+|data:video\/(mp4|quicktime);base64,.+)/.test(video))
    throw Error('Upload an MP4 or MOV clip or paste a direct HTTPS video link.');
  if(keys.fal){
    const key=keys.fal;
    const headers={Authorization:'Key '+key,'Content-Type':'application/json'};
    const assets=await Promise.all([upload(image,key,'fal'),upload(video,key,'fal')]).catch(error=>{
      if(!keys.wave)throw error;
      return null;
    });
    if(assets){
      const submit=await fetch('https://queue.fal.run/'+model.fal,{method:'POST',headers,
        body:JSON.stringify({...settings,image_url:assets[0],video_url:assets[1]})});
      // Never dispatch a second paid request after acceptance or ambiguous failure.
      if(submit.ok){
        const {request_id}=await submit.json();
        if(!/^[\w-]+$/.test(request_id))throw Error('Missing motion job ID.');
        return (version==='3.0'?'fal3_':'fal_')+request_id;
      }
      if(!keys.wave || ![401,402,403,404,429].includes(submit.status))
        throw Error('Motion request rejected by fal ('+submit.status+').');
    }
  }
  if(!keys.wave)throw Error('Motion generation is unavailable.');
  const [photo,clip]=await Promise.all([upload(image,keys.wave,'wave'),upload(video,keys.wave,'wave')]);
  const result=await fetch(wave+'/'+model.wave,{method:'POST',
    headers:{Authorization:'Bearer '+keys.wave,'Content-Type':'application/json'},
    body:JSON.stringify({...settings,image:photo,video:clip})});
  if(!result.ok)throw Error('WaveSpeed motion request failed ('+result.status+').');
  const id=(await result.json()).data?.id;
  if(typeof id!=='string'||!/^[\w-]+$/.test(id))throw Error('Missing WaveSpeed motion job ID.');
  return (version==='3.0'?'wave3_':'wave_')+id;
}

export async function motionResult(job:string,keys:Keys){
  const parts=/^(fal|wave)(3?)_([\w-]+)$/.exec(job);
  if(!parts)throw Error('Invalid motion job.');
  const isFal=parts[1]==='fal';
  const model=models[parts[2]?'3.0':'2.6'];
  const id=parts[3];
  const url=isFal?fal+'/requests/'+id:wave+'/predictions/'+id+'/result';
  const headers={Authorization:isFal?'Key '+keys.fal:'Bearer '+keys.wave};
  const response=await fetch(isFal?url+'/status':url,{headers,signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error('Motion status unavailable.');
  const json=await response.json();
  const state=String(isFal?json.status:json.data?.status).toLowerCase();
  if(['in_queue','in_progress','queued','created','pending','processing'].includes(state))return null;
  const failed={error:'Motion generation failed. Try a 3–30 second clip with a single clearly visible person.'};
  if(state!=='completed')return failed;
  let videoUrl=json.data?.outputs?.[0];
  if(isFal){
    const result=await fetch(url,{headers,signal:AbortSignal.timeout(15000)});
    if(result.status===429||result.status>=500)throw Error('Motion result unavailable.');
    if(!result.ok)return failed;
    videoUrl=(await result.json()).video?.url;
  }
  if(typeof videoUrl!=='string'||!videoUrl.startsWith('https://'))return failed;
  return {videoUrl,model:isFal?model.fal:model.wave};
}
