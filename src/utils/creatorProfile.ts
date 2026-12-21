import { useState, useEffect, useCallback } from 'react';
import { CreatorProfile } from '../types';
import { accountLocalStorage, getActiveStorageUserId } from './accountStorage';

export const CREATOR_PROFILE_KEY = 'ai_studio_creator_profile';
export const CREATOR_PROFILE_EVENT = 'ai_studio_creator_profile_updated';

export const DEFAULT_CREATOR_PROFILE: CreatorProfile = {
  name: 'Creator', role: '', appearance: '', bio: '', photos: [],
};

let sessionCreator: {id: string; name: string} | undefined;

export function setCreatorSession(user: {id: string; user_metadata?: Record<string, unknown>} | null) {
  const meta = user?.user_metadata;
  const name = [meta?.display_name, meta?.full_name, meta?.name]
    .find((v): v is string => typeof v === 'string' && !!v.trim());
  sessionCreator = user && name ? {id: user.id, name: name.trim().slice(0, 80)} : undefined;
}

export function getCreatorProfile(): CreatorProfile {
  const defaults = {...DEFAULT_CREATOR_PROFILE, photos: [] as string[]};
  if (sessionCreator && sessionCreator.id === getActiveStorageUserId()) defaults.name = sessionCreator.name;
  try {
    const raw = accountLocalStorage.getItem(CREATOR_PROFILE_KEY);
    if (!raw) {
      return defaults;
    }
    const parsed = JSON.parse(raw);
    return {
      ...defaults,
      ...parsed,
      photos: Array.isArray(parsed.photos) ? parsed.photos : [],
      primaryPhoto: parsed.primaryPhoto || (Array.isArray(parsed.photos) && parsed.photos.length > 0 ? parsed.photos[0] : undefined),
    };
  } catch (err) {
    console.error('Failed to load creator profile from localStorage:', err);
    return defaults;
  }
}

function safeSetLocalStorage(key: string, value: string, fallbackWithoutBigImages?: any) {
  try {
    accountLocalStorage.setItem(key, value);
  } catch (quotaErr) {
    console.warn('[LocalStorage Quota] Could not save full profile to localStorage, saving lightweight version:', quotaErr);
    if (fallbackWithoutBigImages) {
      try {
        const lightweight = {
          ...fallbackWithoutBigImages,
          // Filter out giant base64 data URLs to prevent quota crash, keep /uploads/ paths
          photos: (fallbackWithoutBigImages.photos || []).filter((p: string) => !p.startsWith('data:image')),
          primaryPhoto: fallbackWithoutBigImages.primaryPhoto?.startsWith('data:image') ? undefined : fallbackWithoutBigImages.primaryPhoto
        };
        accountLocalStorage.setItem(key, JSON.stringify(lightweight));
      } catch (innerErr) {
        console.error('[LocalStorage Quota] Even lightweight save failed:', innerErr);
      }
    }
  }
}

export async function fetchServerCreatorProfile(): Promise<CreatorProfile | null> {
  return accountLocalStorage.getItem(CREATOR_PROFILE_KEY) ? getCreatorProfile() : null;
}

export async function saveCreatorProfileAsync(updates: Partial<CreatorProfile>): Promise<CreatorProfile> {
  const current = getCreatorProfile();
  const updated: CreatorProfile = {
    ...current,
    ...updates,
    photos: updates.photos !== undefined ? updates.photos : current.photos,
  };

  if (updated.photos.length > 0) {
    if (!updated.primaryPhoto || !updated.photos.includes(updated.primaryPhoto)) {
      updated.primaryPhoto = updated.photos[0];
    }
  } else {
    updated.primaryPhoto = undefined;
  }

  // Save to localStorage
  safeSetLocalStorage(CREATOR_PROFILE_KEY, JSON.stringify(updated), updated);

  if (updated.name) {
    accountLocalStorage.setItem('persona_user_name', updated.name);
  }

  // Dispatch custom event for real-time reactivity
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CREATOR_PROFILE_EVENT, { detail: updated }));
  }

  return updated;
}

export function saveCreatorProfile(updates: Partial<CreatorProfile>): CreatorProfile {
  const current = getCreatorProfile();
  const updated: CreatorProfile = {
    ...current,
    ...updates,
    photos: updates.photos !== undefined ? updates.photos : current.photos,
  };

  if (updated.photos.length > 0) {
    if (!updated.primaryPhoto || !updated.photos.includes(updated.primaryPhoto)) {
      updated.primaryPhoto = updated.photos[0];
    }
  } else {
    updated.primaryPhoto = undefined;
  }

  safeSetLocalStorage(CREATOR_PROFILE_KEY, JSON.stringify(updated), updated);

  if (updated.name) {
    accountLocalStorage.setItem('persona_user_name', updated.name);
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CREATOR_PROFILE_EVENT, { detail: updated }));
  }

  return updated;
}

export function useCreatorProfile(): [CreatorProfile, (updated: Partial<CreatorProfile>) => Promise<CreatorProfile>] {
  const [profile, setProfile] = useState<CreatorProfile>(() => getCreatorProfile());

  useEffect(() => {
    const handleUpdate = (e: Event) => {
      const custom = e as CustomEvent<CreatorProfile>;
      if (custom.detail) {
        setProfile(custom.detail);
      } else {
        setProfile(getCreatorProfile());
      }
    };

    window.addEventListener(CREATOR_PROFILE_EVENT, handleUpdate);
    window.addEventListener('storage', handleUpdate);
    return () => {
      window.removeEventListener(CREATOR_PROFILE_EVENT, handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  const update = useCallback(async (updates: Partial<CreatorProfile>) => {
    const saved = await saveCreatorProfileAsync(updates);
    setProfile(saved);
    return saved;
  }, []);

  return [profile, update];
}
