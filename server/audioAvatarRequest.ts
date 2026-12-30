import {INFINITE_HD, INFINITE_SD} from '../shared/avatarModels';
// AI Talking Photos now accepts text and generates its own voice. Existing
// studio callers supply a selected voice/audio, so retain it with InfiniteTalk.
export function audioAvatarModel(model?:string):string {
  return !model || model==='wavespeed' || model===INFINITE_SD || model==='wavespeed-ai/ai-talking-photos' ? INFINITE_HD : model;
}
export function buildAudioAvatarRequest(image:string,audio:string,model?:string,conversation=false) {
  if(!image)throw new Error('A verified image is required');
  if(!audio)throw new Error('Speech audio is required');
  if (model === INFINITE_SD) return {image, audio, resolution:'480p'};
  return {
    image, audio, resolution:'720p',
    prompt:conversation
      ? 'Locked camera. Preserve the same identity, hair, head angle, background and lighting. Expressive natural speech when audible. During silence listen attentively with closed lips, subtle eye movements, a slight nod and natural blinks. Stay in frame.'
      : 'Locked camera, same framing and lighting as the portrait. The speaker maintains the original head angle and gaze throughout, speaking calmly with subtle natural lip and jaw movement, gentle breathing and occasional soft blinks. Preserve the exact facial proportions, eye shape, eyebrows, skin texture and hair. Keep shoulders relaxed and head steady.',
    seed:27,
  };
}

export async function buildSyncRequest(video:string,audio:string,upload:(blob:Blob)=>Promise<string>) {
  async function source(value:string,kind:'video'|'audio') {
    if (/^https:\/\//i.test(value)) return value;
    const match=/^data:((?:audio|video)\/[\w.+-]+)(?:;codecs=[\w.,-]+)?;base64,/i.exec(value);
    if (!match || !match[1].startsWith(kind+'/')) throw Error('Choose a valid '+kind+' file.');
    const bytes=new Uint8Array(Buffer.from(value.slice(match[0].length),'base64'));
    if(!bytes.length) throw Error('Empty '+kind+' file.');
    return upload(new Blob([bytes],{type:match[1]}));
  }
  const [video_url,audio_url]=await Promise.all([source(video,'video'),source(audio,'audio')]);
  return {video_url,audio_url,sync_mode:'cut_off'};
}
