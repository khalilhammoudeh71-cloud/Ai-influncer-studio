import type { GeneratedImage, Persona } from '../types';
import { REFERENCE_UPLOAD_MODEL, UNASSIGNED_LIBRARY_ID } from '../../shared/studioLibrary';

export type LibrarySource = 'profile' | 'upload' | 'generated';
export type StudioLibraryItem = GeneratedImage & {
  personaId: string;
  personaName: string;
  source: LibrarySource;
  storage: 'persona' | 'library' | 'cache';
  storagePersonaId: string;
};
export type SavedLibraryImage = GeneratedImage & { personaId: string };
export type LegacyLibraryImage = GeneratedImage & { personaId?: string };

export function libraryMediaKey(value: string) {
  if (value.startsWith('supabase-media://') || value.startsWith('data:')) return value;
  try {
    const url = new URL(value);
    const prefix = '/storage/v1/object/sign/workspace-media/';
    if (url.pathname.startsWith(prefix) && /\.supabase\.(co|in)$/.test(url.hostname)) {
      return 'supabase-media://' + decodeURIComponent(url.pathname.slice(prefix.length));
    }
  } catch { /* A standard image URL or data URL can be keyed as-is. */ }
  return value;
}

export function usableLibraryImage(url?: string) {
  return typeof url === 'string' && /^(https?:\/\/|data:image\/)/i.test(url);
}

function stableId(value: string) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 0x01000193);
  return (hash >>> 0).toString(36);
}

export async function referenceUploadId(group: string, data: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${group}\u0000${data}`));
  return 'ref-' + Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2,'0')).join('');
}

export function personaProfileReferences(persona: Persona) {
  return [
    { url: persona.referenceImage, label: 'Primary reference' },
    { url: persona.avatar, label: 'Persona photo' },
    ...(persona.additionalReferenceImages || []).map(url => ({ url, label: 'Persona reference' })),
    ...(persona.identityReferences || []).map(ref => ({ url: ref.image, label: 'Identity reference' })),
    { url: persona.alternateReferenceImage, label: 'Alternate reference' },
  ];
}

export function parseLegacyLibrary(value: string | null): LegacyLibraryImage[] {
  try {
    const parsed: unknown = JSON.parse(value || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(item => item && typeof item.id === 'string' && typeof item.url === 'string' && !item.url.startsWith('blob:'));
  } catch { return []; }
}

export function buildStudioLibrary(personas: Persona[], rows: SavedLibraryImage[] = [], legacy: LegacyLibraryImage[] = []) {
  const names = new Map(personas.map(persona => [persona.id, persona.name]));
  const items = new Map<string, StudioLibraryItem>();
  const persistedUrls = new Set<string>();

  function add(media: GeneratedImage, rawPersonaId: string | undefined, source: LibrarySource, storage: StudioLibraryItem['storage']) {
    if (!media.url || media.url.startsWith('blob:')) return;
    const personaId = rawPersonaId && names.has(rawPersonaId) ? rawPersonaId : UNASSIGNED_LIBRARY_ID;
    const personaName = names.get(personaId) || 'No persona';
    const mediaKey = libraryMediaKey(media.url);
    const key = JSON.stringify([personaId, media.mediaType || 'image', mediaKey]);
    if (storage !== 'cache') persistedUrls.add(`${media.mediaType || 'image'}:${mediaKey}`);
    const existing = items.get(key);
    if (!existing || (!usableLibraryImage(existing.url) && usableLibraryImage(media.url))) {
      items.set(key, existing
        ? { ...existing, url: media.url }
        : { ...media, prompt: media.prompt || '', personaId, personaName, source, storage, storagePersonaId: rawPersonaId || UNASSIGNED_LIBRARY_ID });
    }
  }

  for (const persona of personas) {
    for (const {url, label} of personaProfileReferences(persona)) {
      if (!url) continue;
      add({ id: `profile-reference:${persona.id}:${stableId(libraryMediaKey(url))}`, url, prompt: label, timestamp: 0, mediaType: 'image' }, persona.id, 'profile', 'persona');
    }
  }
  // Prefer database copies to persona snapshots and older workspace entries.
  for (const media of [...rows, ...personas.flatMap(p => (p.visualLibrary || []).map(media => ({...media, personaId: p.id})))]) {
    add(media, media.personaId, media.model === REFERENCE_UPLOAD_MODEL ? 'upload' : 'generated', 'library');
  }
  for (const media of legacy) {
    if (persistedUrls.has(`${media.mediaType || 'image'}:${libraryMediaKey(media.url)}`)) continue;
    add(media, media.personaId, 'generated', 'cache');
  }
  return [...items.values()];
}
