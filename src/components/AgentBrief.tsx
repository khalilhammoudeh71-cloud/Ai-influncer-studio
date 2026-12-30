import { createContext, useContext, useEffect, useRef } from 'react';
import type { AppDraft } from '../../shared/agentApps';
import { languageName, languageOptions } from '../../shared/dubbing';
import type { ExportFormat } from '../utils/voiceExport';

// Attached originals stay in memory. Planner requests and saved JSON keep
// their existing lightweight representations, even for large videos.
export const originalFile = Symbol('studio-original');
export type StudioBrief = AppDraft & {
  files: File[];
  result?: (summary: string, output?: File) => void;
};
export const AgentBrief = createContext<StudioBrief | undefined>(undefined);

export function useAgentBrief(...ids: string[]) {
  const brief = useContext(AgentBrief);
  return brief && ids.includes(brief.appId) ? brief : undefined;
}

export function useAgentVideo(appId: string, name: string, output?: Blob) {
  const brief = useAgentBrief(appId);
  useEffect(() => {
    if (!brief?.result || !output?.size) return;
    brief.result('Finished ' + name + '.', new File([output], name, { type: output.type || 'video/mp4' }));
  }, [brief, name, output]);
  return { source: brief?.files.find((file) => file.type.startsWith('video/')), prompt: brief?.prompt || '' };
}

export function useVoiceFile(load: (file: File) => Promise<boolean>) {
  const brief = useAgentBrief('voice-dub', 'voice-song', 'voice-isolate');
  const sent = useRef(false);
  // Wait for the parent editor's mount and configuration effects. Never
  // reinsert a removed recording or call a provider on file selection.
  useEffect(() => {
    const file = brief?.files.find((f) => /^(audio|video)\//.test(f.type));
    if (!file || sent.current) return;
    const timer = setTimeout(() => {
      sent.current = true;
      void load(file);
    }, 0);
    return () => clearTimeout(timer);
  }, [brief]);
}

export function voiceFormat(prompt = ''): ExportFormat {
  return (prompt.match(/\b(wav|mp3|m4a|mp4)\b/i)?.[1].toLowerCase() as ExportFormat) || 'wav';
}
export function dubTargets(prompt = '') {
  const targets = prompt.split(/\b(?:to|into)\b/i).pop()!;
  const matches = languageOptions.filter((code) => {
    const label = languageName(code).replace(/[.*+?^$(){}|[\]\\]/g, '\\$&');
    return new RegExp('\\b' + label + '(?!\\w)', 'i').test(targets);
  });
  return matches.filter((code) => !matches.some((other) => other.startsWith(code + '-')));
}

export function requestedCount(prompt: string | undefined, noun: 'frames' | 'hooks', fallback: number) {
  const pattern =
    noun === 'frames'
      ? /\b(\d+)\s+(?:(?:best|2k|video|clear)\s+)*(?:frames?|photos?|angles?|portraits?|stills?)\b/i
      : /\b(\d+)\s+(?:viral\s+)?(?:hooks?|opening lines?)\b/i;
  return Number(prompt?.match(pattern)?.[1]) || fallback;
}
