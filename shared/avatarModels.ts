export const SYNC_LIPSYNC = 'fal-ai/sync-lipsync/v3';
export const INFINITE_HD = 'wavespeed-ai/infinitetalk';
export const INFINITE_SD = 'wavespeed-ai/infinitetalk-480p';

// Each current avatar adapter submits one speech track. Billing minima and
// billing caps are not input limits. Unpublished bounds stay open.
export function avatarAudioPolicy(id: string) {
  const tenMinuteClip = [INFINITE_HD, INFINITE_SD, 'wavespeed-ai/multitalk', 'wavespeed-ai/infinitetalk/video-to-video'].includes(id);
  // The legacy VEED 2 and PixVerse entries currently use the Kling endpoint.
  const kling = ['kwaivgi/kling-lipsync/audio-to-video', 'veed2', 'pixverse'].includes(id);
  return {
    files: 1,
    recording: true,
    min: kling ? 2 : undefined,
    max: tenMinuteClip ? 600 : undefined,
  };
}

export function avatarAudioError(id: string, seconds: number) {
  const {min, max} = avatarAudioPolicy(id);
  if (!Number.isFinite(seconds) || seconds <= 0) return 'Choose a file with a playable audio track.';
  if (min && seconds < min) return `This model needs at least ${min} seconds of audio.`;
  if (max && seconds > max) return `This model accepts up to ${max / 60} minutes of audio.`;
  return '';
}

interface LipSyncModel {
  id: string;
  name: string;
  provider: string;
  inputType: 'image' | 'video';
  desc: string;
}

export const LIPSYNC_MODELS: LipSyncModel[] = [
  { id: INFINITE_SD, name: 'InfiniteTalk 480p', provider: 'Wavespeed', inputType: 'image', desc: 'Standard portrait animation' },
  { id: INFINITE_HD, name: 'InfiniteTalk 720p', provider: 'Wavespeed', inputType: 'image', desc: 'Generate a talking photo using audio/script' },
  { id: 'wavespeed-ai/multitalk', name: 'MultiTalk', provider: 'Wavespeed', inputType: 'image', desc: 'High-realism photo face animator' },
  { id: 'heygen', name: 'HeyGen AI Studio', provider: 'HeyGen', inputType: 'image', desc: 'Studio-quality photo-to-video avatar animator' },
  { id: SYNC_LIPSYNC, name: 'Sync Lipsync v3 · fal', provider: 'fal', inputType: 'video', desc: 'Preserve the original performance while matching new speech' },
  { id: 'bytedance/lipsync/audio-to-video', name: 'Sync 1.0 (ByteDance)', provider: 'ByteDance', inputType: 'video', desc: 'High-fidelity video lipsync' },
  { id: 'kwaivgi/kling-lipsync/audio-to-video', name: 'Sync 2.0 (Kling AI)', provider: 'Kling', inputType: 'video', desc: 'Realtime video lipsync' },
  { id: 'wavespeed-ai/infinitetalk/video-to-video', name: 'InfiniteTalk Video (WaveSpeed)', provider: 'Wavespeed', inputType: 'video', desc: 'Temporal video lip synchronization' },
  { id: 'veed', name: 'VEED Lip-Sync 1.0', provider: 'Veed', inputType: 'video', desc: 'Veed style voice matching animation' },
  { id: 'veed2', name: 'VEED Lip-Sync 2.0', provider: 'Veed', inputType: 'video', desc: 'High-fidelity Veed voice-to-video alignment' },
  { id: 'pixverse', name: 'PixVerse Lip-Sync', provider: 'PixVerse', inputType: 'video', desc: 'Pixverse character lipsync editor' },
];

export const avatarModelOptions = LIPSYNC_MODELS.map(model => ({
  id: model.id,
  name: model.name + (model.inputType === 'video' ? ' (Video)' : ' (Photo)'),
  company: model.name.startsWith('InfiniteTalk') ? 'InfiniteTalk' : undefined,
}));
