import { SOPHON_VOICE_MODEL, sophonVoiceStorageKey, type SophonVoiceBinding } from '../../shared/sophonVoice';
import { QWEN_VOICE_MODEL, QWEN_VOICE_REGION, qwenVoiceStorageKey, type QwenVoiceBinding } from '../../shared/qwenVoice';
import {accountLocalStorage} from './accountStorage';

export function readQwenVoice(personaId?: string): QwenVoiceBinding | null {
  try {
    const binding = JSON.parse(accountLocalStorage.getItem(qwenVoiceStorageKey(personaId)) || 'null');
    return binding?.voice && binding?.proof && binding.model === QWEN_VOICE_MODEL && binding.region === QWEN_VOICE_REGION ? binding : null;
  } catch { return null; }
}

export function readSophonVoice(personaId?: string): SophonVoiceBinding | null {
  try {
    const binding = JSON.parse(accountLocalStorage.getItem(sophonVoiceStorageKey(personaId)) || 'null');
    return binding?.voice && binding?.proof && binding.model === SOPHON_VOICE_MODEL ? binding : null;
  } catch { return null; }
}
