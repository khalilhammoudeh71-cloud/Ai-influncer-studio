import { soundApps, soundCardId, soundShortcuts } from '../../shared/studioCatalog';
import { AudioLines, BookOpen, Languages, Music2, Library, Mic, Volume2, Waves, Wand2 } from 'lucide-react';
import type { VoicePanel } from './ElevenLabsVoiceTools';
import type { Shelf } from './toolCatalog';

export type VoiceDestination = 'write' | 'clone' | 'grok' | 'song' | 'dub' | VoicePanel;

const icons = {
  'voice-studio': Volume2,
  'voice-clone': Mic,
  'voice-dub': Languages,
  'voice-song': Music2,
  'voice-isolate': Waves,
  'voice-changer': AudioLines,
  'voice-design': Wand2,
  'voice-library': Library,
  'voice-dictionaries': BookOpen,
};
export const soundTools = soundApps.map(app => ({ ...app, icon: icons[app.id] })) satisfies readonly {id:string; destination: VoiceDestination; icon: typeof Mic}[];

export function soundDestination(id: string): VoiceDestination | undefined {
  return soundShortcuts.find(tool => tool.id === id)?.destination
    ?? soundTools.find(tool => tool.id === id)?.destination;
}

export function restoreToolList(saved: unknown): string[] {
  if (!Array.isArray(saved)) return [];
  return [...new Set(saved.filter(id => typeof id === 'string').map(soundCardId))];
}

export const soundShelves: Shelf[] = [...new Set(soundTools.map(tool => tool.category))].map(category => ({
  category, group: category,
  cards: soundTools.filter(tool => tool.category === category).map(tool => [
    tool.id, tool.title, tool.summary, '',
    tool.id === 'voice-studio' ? '/assets/create-hub/voice-audio.jpg' : `/toolkit/sound/${tool.id}.webp`,
  ]),
}));
