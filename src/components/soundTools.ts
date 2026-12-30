import { VOICE_TOOL_NAME } from '../../shared/voiceIsolation';
import { AudioLines, BookOpen, Languages, Music2, Library, Mic, MicVocal, SlidersHorizontal, Sparkles, Volume2, Waves, Wand2 } from 'lucide-react';
import { SPOKEN_MODEL_CHOICES } from '../../shared/voiceModelChoices';
import type { VoicePanel } from './ElevenLabsVoiceTools';
import type { Shelf } from './toolCatalog';

export type VoiceDestination = 'write' | 'clone' | 'grok' | 'song' | 'dub' | VoicePanel;

export const soundTools = [
  { id: 'voice-studio', icon: Volume2, destination: 'write', category: 'Speech',
    title: 'Voice Studio', summary: 'Write a script, choose a voice and export the audio.' },
  { id: 'voice-clone', icon: Mic, destination: 'clone', category: 'Speech',
    title: 'Clone a voice', summary: `Choose from ${SPOKEN_MODEL_CHOICES.length} models, including ElevenLabs, MiniMax, Qwen and Fish Audio.` },
  { id: 'voice-grok', icon: MicVocal, destination: 'grok', category: 'Speech',
    title: 'Clone with Grok', summary: 'Create a custom Grok voice or choose a saved one.' },
  { id: 'voice-dub', icon: Languages, destination: 'dub', category: 'Audio',
    title: 'Dubbing', summary: 'Translate speech into multiple languages and export audio, video or subtitles.' },
  { id: 'voice-song', icon: Music2, destination: 'song', category: 'Audio',
    title: 'Song Studio', summary: 'Polish your singing, tune notes and add a backing band.' },
  { id: 'voice-isolate', icon: Waves, destination: 'isolate', category: 'Audio',
    title: VOICE_TOOL_NAME, summary: 'Clean audio or video, isolate the main speaker and balance the volume.' },
  { id: 'voice-changer', icon: AudioLines, destination: 'changer', category: 'Audio',
    title: 'Voice Changer', summary: 'Convert a recording to a selected ElevenLabs voice.' },
  { id: 'voice-remix', icon: SlidersHorizontal, destination: 'remix', category: 'Audio',
    title: 'Voice Remix', summary: 'Adjust the sound of an existing ElevenLabs voice.' },
  { id: 'voice-design', icon: Wand2, destination: 'design', category: 'Voices',
    title: 'Voice Design', summary: 'Describe a new voice and compare ElevenLabs previews.' },
  { id: 'voice-library', icon: Library, destination: 'library', category: 'Voices',
    title: 'Voice Library', summary: 'Search community voices on ElevenLabs.' },
  { id: 'voice-professional', icon: Sparkles, destination: 'professional', category: 'Voices',
    title: 'Professional Clone', summary: 'Train a verified ElevenLabs clone with longer recordings.' },
  { id: 'voice-dictionaries', icon: BookOpen, destination: 'dictionaries', category: 'Voices',
    title: 'Pronunciation dictionaries', summary: 'Set how ElevenLabs pronounces names and special terms.' },
] as const satisfies readonly {id: string; icon: typeof Mic; destination: VoiceDestination; category: string; title: string; summary: string}[];

export const soundShelves: Shelf[] = [...new Set(soundTools.map(tool => tool.category))].map(category => ({
  category, group: category,
  cards: soundTools.filter(tool => tool.category === category).map(tool => [tool.id, tool.title, tool.summary, '']),
}));
