import { useSyncExternalStore } from 'react';
import type { VisualReviewModel, VisualReviewSelection } from '../../shared/visualReviewModels';
import { accountLocalStorage } from '../utils/accountStorage';
import { ControlSelect } from './PersonaControls';

const imageKey = 'persona_chat_image_reviewer';
const videoKey = 'persona_chat_video_reviewer';
const change = 'persona-review-model-changed';
function subscribe(refresh: () => void) {
  window.addEventListener(change, refresh);
  window.addEventListener('storage', refresh);
  return () => {
    window.removeEventListener(change, refresh);
    window.removeEventListener('storage', refresh);
  };
}

// Read at submission as well as in settings. Long-running call handlers may
// have been attached before the user changed their review preferences.
export function reviewSelection(kind: 'image' | 'video'): VisualReviewSelection {
  const imageReviewModelId = accountLocalStorage.getItem(imageKey) ?? undefined;
  if (kind === 'image') return { imageReviewModelId };
  return { imageReviewModelId, videoReviewModelId: accountLocalStorage.getItem(videoKey) ?? undefined };
}

function Reviewer({ models, video, loaded }: { models: VisualReviewModel[]; video: boolean; loaded: boolean }) {
  const key = video ? videoKey : imageKey;
  const saved = useSyncExternalStore(subscribe, () => accountLocalStorage.getItem(key), () => null);
  const available = models.filter(m => !video || m.video);
  const current = saved ?? available.find(m => m.provider === 'Google')?.id;
  const selected = available.find(m => m.id === current);
  const choices = available.map(m => ({ id: m.id, name: `${m.name} · ${m.provider}` }));
  const missing = !loaded ? 'Loading…' : !available.length ? 'No reviewer available' : saved ? 'Unavailable · choose again' : 'Choose model';
  return <ControlSelect label={video ? 'Video review model' : 'Image review model'}
    value={selected?.id ?? ''} disabled={!loaded || !available.length}
    choices={selected ? choices : [{ id: '', name: missing, disabled: true }, ...choices]}
    onChange={id => {
      accountLocalStorage.setItem(key, id);
      window.dispatchEvent(new Event(change));
    }} />;
}

export function PersonaReviewControls({ models, loaded, adult }: { models: VisualReviewModel[]; loaded: boolean; adult: boolean }) {
  return <fieldset className="min-w-0 space-y-2 border-t border-white/10 pt-3">
    <legend className="pr-3 text-sm font-medium">Identity checks</legend>
    <div className="grid gap-3 sm:grid-cols-2">
      <Reviewer models={models} loaded={loaded} video={false} />
      <Reviewer models={models} loaded={loaded} video />
    </div>
    <p className="text-xs leading-relaxed text-zinc-400">
      The selected provider compares the result with your saved reference. Image review also covers opening frames. Video review checks the finished clip.
    </p>
    {adult && <p className="text-xs leading-relaxed text-[#E7C477]">NSFW is on. Manual choices stay selected. Each provider applies its own content rules.</p>}
  </fieldset>;
}
