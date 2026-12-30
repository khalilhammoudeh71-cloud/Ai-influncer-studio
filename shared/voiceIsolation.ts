export const VOICE_TOOL_NAME = 'Voice Isolater and Enhancer';
export const MAX_VOICE_SECONDS = 600;
export type SpeechRange = { start: number; end: number };
export type SpeakerTrack = {
  ranges: SpeechRange[];
  seconds: number;
};
export type IsolationResult = {
  status: 'ready' | 'failed' | 'unknown';
  audioUrl?: string;
  speakers?: SpeakerTrack[];
  message?: string;
};

// Only retain time ranges. Neither the transcript nor provider speaker IDs
// need to be persisted in the workspace or sent back to the browser.
export function speakerTracks(words: unknown): SpeakerTrack[] {
  if (!Array.isArray(words)) return [];
  const speech = words.filter(w =>
    w?.type === 'word' && typeof w.speaker_id === 'string' && w.speaker_id &&
    Number.isFinite(w.start) && Number.isFinite(w.end) &&
    w.start >= 0 && w.start < w.end && w.end <= MAX_VOICE_SECONDS + 1
  ).sort((a, b) => a.start - b.start);
  const bySpeaker = new Map<string, SpeakerTrack>();
  for (let i = 0; i < speech.length; i++) {
    const { speaker_id: id, start, end } = speech[i];
    const track = bySpeaker.get(id) ?? { ranges: [], seconds: 0 };
    const last = track.ranges[track.ranges.length - 1];
    track.seconds += Math.max(0, end - Math.max(last?.end ?? 0, start));
    if (last && (start <= last.end || (speech[i-1].speaker_id === id && start - last.end < 0.28))) {
      last.end = Math.max(last.end, end);
    } else {
      track.ranges.push({ start, end });
    }
    bySpeaker.set(id, track);
  }
  return [...bySpeaker.values()].sort((a, b) => b.seconds - a.seconds);
}

// Feather the edges of each phrase, leaving room for initial consonants
// and breath tails without extending the window into a neighbour's turn.
export function speakerWindows(tracks: SpeakerTrack[], index: number): SpeechRange[] {
  const others = tracks.flatMap((track, i) => i === index ? [] : track.ranges).sort((a, b) => a.start - b.start);
  const windows: SpeechRange[] = [];
  let cursor = 0;
  let previousEnd = 0;
  for (const range of tracks[index]?.ranges ?? []) {
    while (cursor < others.length && others[cursor].start < range.start) {
      previousEnd = Math.max(previousEnd, others[cursor++].end);
    }
    const start = Math.max(range.start - 0.09, Math.min(range.start, previousEnd));
    const end = Math.min(range.end + 0.14, Math.max(range.end, others[cursor]?.start ?? Infinity));
    const last = windows[windows.length - 1];
    if (last && last.end >= start) last.end = Math.max(last.end, end);
    else windows.push({ start, end });
  }
  return windows;
}
