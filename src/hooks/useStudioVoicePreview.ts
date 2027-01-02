import { authFetch, TTS_VOICES } from '../services/imageService';
import { useLibraryPreview } from './useLibraryPreview';

export function useStudioVoicePreview(isOpen: boolean) {
  const {preview, toggle, stop} = useLibraryPreview(isOpen);

  const handleVoicePreview = async (voiceId: string) => {
    const voice = TTS_VOICES.find(item => item.id === voiceId);
    if (!voice) return stop();
    const text = `Hi! I am ${voice.name}. This is how I sound.`;
    return toggle({kind:'provider', id:voiceId, text}, async signal => {
      const response = await authFetch('/api/generate-speech', {
        signal,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({text, voice:voice.id, engine:voice.engine || 'openai'}),
      });
      if (signal.aborted || !response.ok) return;
      const { audioUrl } = await response.json();
      return audioUrl;
    });
  };
  return {previewingVoice:preview?.id ?? null, handleVoicePreview, stopPreview:stop};
}
