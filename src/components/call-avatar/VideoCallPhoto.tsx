import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { accountLocalStorage, getActiveStorageUserId } from '../../utils/accountStorage';
import { portraitKey } from '../../utils/avatarPortrait';
import { automatic } from '../../../shared/studioRouting';
import { readMode } from '../StudioRouting';
import { callPhoto, type CallFace } from './portraits';
import { CallPhotoThumbnail } from './CallPhotoThumbnail';
import { availableCallPhotos, callPreference, chosenCallPhoto, saveRelaxedPose, videoPhotoKey } from './personaVideoPhoto';

const poseEdit = 'Lower the raised arm and let both hands rest naturally in the lap if seated, or at the sides if standing. Keep hands below the chest. Keep the face, expression, proportions, hairstyle, clothing, setting, lighting and camera position identical. Preserve the exact frame and visible body. Only change arm and hand placement.';

export function VideoCallPhoto({face}:{face:CallFace}) {
  const owner = getActiveStorageUserId();
  const primary = callPhoto(face);
  if (!owner || !primary) return null;
  return <PhotoChoices key={JSON.stringify([owner,face.id,portraitKey(primary)])} face={face} owner={owner} primary={primary}/>;
}

function PhotoChoices({face,owner,primary}:{face:CallFace;owner:string;primary:string}) {
  const key = videoPhotoKey(face.id);
  const [preference, setPreference] = useState(() => {
    try { return accountLocalStorage.getItem(key); } catch { return null; }
  });
  const selected = chosenCallPhoto(face,preference,owner);
  const [preview, setPreview] = useState('');
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const job = useRef<AbortController | null>(null);
  useEffect(() => () => job.current?.abort(),[]);
  function current(signal: AbortSignal) {
    return !signal.aborted && owner === getActiveStorageUserId();
  }
  function save(value: string | null) {
    if (getActiveStorageUserId() !== owner) return;
    if (value) accountLocalStorage.setItem(key,value);
    else accountLocalStorage.removeItem(key);
    setPreference(value);
    setPreview('');
    setError('');
  }
  async function edit() {
    if (job.current || getActiveStorageUserId() !== owner) return;
    const {signal} = job.current = new AbortController();
    setProgress('Creating a hands-down preview…');
    setError('');
    try {
      const [{editImage}, {resolvePortraitUrl}] = await Promise.all([
        import('../../services/imageService'), import('../../services/workspaceMediaService'),
      ]);
      const source = await resolvePortraitUrl(primary);
      if (!current(signal)) return;
      const {imageUrl} = await editImage(source, poseEdit, automatic('pose',readMode()), undefined, undefined, 'review');
      if (!current(signal)) return;
      if (!imageUrl || portraitKey(imageUrl) === portraitKey(primary)) throw Error('No new image was returned.');
      setPreview(await resolvePortraitUrl(imageUrl));
    } catch {
      if (current(signal)) setError('Couldn’t create the preview. Your call photo is unchanged.');
    } finally {
      job.current = null;
      if (current(signal)) setProgress('');
    }
  }
  async function approve() {
    if (job.current || !preview || getActiveStorageUserId() !== owner) return;
    const {signal} = job.current = new AbortController();
    setProgress('Checking the face against the profile…');
    setError('');
    try {
      const [{api}, {readPortrait}, media] = await Promise.all([
        import('../../services/apiService'), import('./portrait'), import('../../services/workspaceMediaService'),
      ]);
      const {image} = await readPortrait(preview, signal);
      if (!current(signal)) return;
      // Store an owned object reference, never a temporary provider URL.
      const blob = await new Promise<Blob>((resolve,reject) => image.toBlob(
        value => value ? resolve(value) : reject(Error('Image unavailable')), 'image/jpeg',0.96));
      if (!current(signal)) return;
      const pose = await media.uploadPortraitFrame(blob);
      if (!current(signal)) return;
      const [anchor,candidate] = await Promise.all([primary,pose].map(media.resolvePortraitUrl));
      if (!current(signal)) return;
      const next = await saveRelaxedPose(face,pose,owner,()=>api.personaIdentity.review(anchor,candidate));
      if (current(signal)) save(next);
    } catch (e) {
      if (current(signal)) setError(e instanceof DOMException ? 'Couldn’t save the call photo in this browser.' :
        'Couldn’t verify or save this preview. Your call photo is unchanged.');
    } finally {
      job.current = null;
      if (current(signal)) setProgress('');
    }
  }
  const choices = availableCallPhotos(face);
  return <details className="group rounded-xl border border-white/10 bg-black/20 text-sm text-zinc-100">
    <summary className="flex cursor-pointer list-none items-center gap-3 p-3">
      <CallPhotoThumbnail key={selected} src={selected} className="h-14 w-11 rounded-lg bg-black object-contain"/>
      <span className="min-w-0 flex-1"><strong className="block">Video call photo</strong>
        <span className="text-xs text-zinc-400">{selected===primary?'Using profile photo':'Custom photo for calls on this device'}</span>
      </span><ChevronDown size={18} className="shrink-0 transition-transform group-open:rotate-180"/>
    </summary>
    <div className="space-y-3 px-3 pb-3">
      <p className="text-zinc-300">A raised hand in the photo can repeat during calls. Choose a pose with hands resting low. Your profile stays the same.</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Approved call photos">
        {choices.map((photo,index)=><button key={index} type="button" disabled={!!progress}
          aria-pressed={selected===photo} className="relative rounded-xl border border-white/15 p-1 aria-pressed:border-[#E7C477] aria-pressed:text-[#E7C477]"
          onClick={()=>{
            try { save(index===0 ? null : callPreference(face,photo)); }
            catch { setError('Couldn’t save that photo for video calls.'); }
          }}>
          <CallPhotoThumbnail key={photo} src={photo} className="h-24 w-20 rounded-lg bg-black object-contain"/>
          <span className="text-xs">{index===0?'Profile':'Photo '+(index+1)}</span>
          {selected===photo && <Check size={18} className="absolute right-1 top-1 rounded-full bg-[#E7C477] p-0.5 text-black"/>}
        </button>)}
      </div>
      {preview ? <>
        <img src={preview} alt="Proposed hands-down pose" className="max-h-64 w-full rounded-lg bg-black object-contain"/>
        <p>Check the hands, face and framing before using this photo.</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={!!progress} className="min-h-11 rounded-xl bg-[#E7C477] px-3 font-semibold text-black" onClick={approve}>Verify and use for calls</button>
          <button type="button" disabled={!!progress} className="min-h-11 px-3" onClick={()=>{setPreview('');setError('');}}>Discard</button>
        </div>
      </> : <>
        <button type="button" disabled={!!progress} className="min-h-11 w-full rounded-xl border border-[#E7C477]/40 bg-[#E7C477]/10 px-2 font-medium text-[#E7C477]" onClick={edit}>Create hands-down preview</button>
        <p className="text-xs text-zinc-400">Uses image credits to edit a copy of the profile photo. No video call starts.</p>
      </>}
      {progress && <p role="status">{progress}</p>}
      {error && <p role="alert" className="text-amber-200">{error}</p>}
    </div>
  </details>;
}
