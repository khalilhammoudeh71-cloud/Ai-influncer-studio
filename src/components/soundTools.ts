import { soundApps } from '../../shared/studioCatalog';
import { AudioLines, BookOpen, Languages, Music2, Library, Mic, MicVocal, SlidersHorizontal, Sparkles, Volume2, Waves, Wand2 } from 'lucide-react';
import type { VoicePanel } from './ElevenLabsVoiceTools';
import type { Shelf } from './toolCatalog';

export type VoiceDestination = 'write' | 'clone' | 'grok' | 'song' | 'dub' | VoicePanel;

const icons = {
  'voice-studio': Volume2,
  'voice-clone': Mic,
  'voice-grok': MicVocal,
  'voice-dub': Languages,
  'voice-song': Music2,
  'voice-isolate': Waves,
  'voice-changer': AudioLines,
  'voice-remix': SlidersHorizontal,
  'voice-design': Wand2,
  'voice-library': Library,
  'voice-professional': Sparkles,
  'voice-dictionaries': BookOpen,
};
export const soundTools = soundApps.map(app => ({ ...app, icon: icons[app.id] })) satisfies readonly {id:string; destination: VoiceDestination; icon: typeof Mic}[];

export const soundShelves: Shelf[] = [...new Set(soundTools.map(tool => tool.category))].map(category => ({
  category, group: category,
  cards: soundTools.filter(tool => tool.category === category).map(tool => [tool.id, tool.title, tool.summary, '']),
}));
