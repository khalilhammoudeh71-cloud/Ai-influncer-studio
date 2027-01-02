import { getVideoModelType } from '../../shared/mediaDefaults';

export function videoSourceType(mode: 'edit' | 'extend' | 'generate', hasImage: boolean) {
  if (mode === 'edit') return 'video-to-video';
  return mode === 'extend' || hasImage ? 'image-to-video' : 'text-to-video';
}

export function compatibleVideoModels<T extends {id: string}>(models: T[], type: ReturnType<typeof videoSourceType>) {
  return models.filter(model => getVideoModelType(model) === type);
}

const ratios = [
  { value: '16:9', label: '16:9 Landscape' },
  { value: '9:16', label: '9:16 Shorts' },
  { value: '1:1', label: '1:1 Square' },
];
const resolutions = [
  { value: '720p', label: '720p High Def' },
  { value: '1080p', label: '1080p Full HD' },
];
const wideRatios = [...ratios, { value: '4:3', label: '4:3 Standard' },
  { value: '3:4', label: '3:4 Portrait' }, { value: '21:9', label: '21:9 Wide' }];
const highResolutions = [...resolutions, { value: '4k', label: '4K Ultra HD' }];

export function videoSettings(provider: string | undefined, ratio: string, resolution: string) {
  const google = provider?.toLowerCase().includes('google');
  const videoAspectRatioOptions = google ? ratios : wideRatios;
  const videoResolutionOptions = google ? resolutions : highResolutions;
  return {
    videoAspectRatioOptions, videoResolutionOptions,
    selectedVideoAspectRatio: videoAspectRatioOptions.find(option => option.value === ratio)?.value ?? '16:9',
    selectedVideoResolution: videoResolutionOptions.find(option => option.value === resolution)?.value ?? '720p',
  };
}

export function videoSourceReady(
  mode: 'generate' | 'edit' | 'extend', imageModel: boolean, videoModel: boolean,
  hasVideo: boolean, hasResult: boolean, hasImage: boolean,
) {
  if (mode === 'extend') return hasVideo || hasResult;
  if (mode === 'edit') return hasVideo;
  return (!imageModel || hasImage) && (!videoModel || hasVideo);
}
