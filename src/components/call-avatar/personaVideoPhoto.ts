import { portraitKey, portraitOptions } from '../../utils/avatarPortrait';
import { callPhoto, type CallFace } from './portraits';

export const videoPhotoKey = (id: string) => 'video-call-photo_' + id;

export const poseEdits = {
  relaxed: 'Lower the raised arm and let both hands rest naturally in the lap if seated, or at the sides if standing. Keep hands below the chest. Keep the face, expression, proportions, hairstyle, clothing, setting, lighting and camera position identical. Preserve the exact frame and visible body. Only change arm and hand placement.',
  gestures: 'Create a natural front-facing video call portrait of the same adult. Preserve the face, features, hair, outfit, jewelry, body proportions, setting and lighting. Keep everything already visible. Extend a tight crop only as needed to include the waist, with both hands relaxed and clearly visible near the waist. Leave a little room around both elbows. Shoulders relaxed, arms free to move, gaze at camera and lips gently closed. Keep the exact clothing coverage and keep the face prominent.',
} as const;

export function availableCallPhotos(face: CallFace) {
  const primary = callPhoto(face);
  if (!primary) return [];
  const alternatives = face.identityReferences === undefined
    ? [face.avatar, face.alternateReferenceImage, ...(face.additionalReferenceImages || [])]
    : face.identityReferences.filter(ref => ref.approved).map(ref => ref.image);
  return portraitOptions([primary, ...alternatives]);
}

// Only persist a stable identifier, never inline photo bytes or signed URL tokens.
function photoId(image?: string) {
  const key = portraitKey(image || '');
  return key.length <= 1024 && !/^(?:data|blob):|[?#]/i.test(key) ? key : '';
}

export function callPreference(face: CallFace, selected: string) {
  const primary = photoId(callPhoto(face)), photo = photoId(selected);
  if (!primary || !photo || !availableCallPhotos(face).includes(selected))
    throw Error('Save and approve this reference in Personas first.');
  return JSON.stringify({primary, photo});
}

function ownedPose(value: unknown, owner: string) {
  return !!owner && typeof value === 'string' && value.startsWith('supabase-media://' + owner + '/image/')
    && !value.includes('..') && photoId(value) === value;
}

export async function saveRelaxedPose(
  face: CallFace, pose: string, owner: string, review: () => Promise<{status:string}>,
) {
  const primary = photoId(callPhoto(face));
  if (!primary || !ownedPose(pose, owner) || primary === pose)
    throw Error('Save the original photo and try a different preview.');
  if ((await review()).status !== 'passed')
    throw Error('Couldn’t verify the face in this preview. Your call photo hasn’t changed.');
  return JSON.stringify({primary, pose});
}

export function chosenCallPhoto(face: CallFace, value: string | null, owner: string) {
  const primary = callPhoto(face);
  if (!value || !primary || !photoId(primary)) return primary;
  try {
    const choice = JSON.parse(value);
    if (choice.primary !== photoId(primary)) return primary;
    if (ownedPose(choice.pose,owner)) return choice.pose as string;
    if (choice.photo) return availableCallPhotos(face).find(item=>photoId(item)===choice.photo) || primary;
  } catch { /* A malformed preference cannot grant access to a photo. */ }
  return primary;
}
