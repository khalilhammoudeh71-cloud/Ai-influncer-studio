export const UNASSIGNED_LIBRARY_ID = 'none';
export const REFERENCE_UPLOAD_MODEL = 'reference-upload';

export function isLibraryImageJob(kind: string, mediaType: string) {
  return mediaType === 'image' && (kind === 'image' || kind === 'edit' || kind === 'upscale');
}
