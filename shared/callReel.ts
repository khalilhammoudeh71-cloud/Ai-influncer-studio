import type { Turn } from './conversation';

export type ReelLine = Turn & { start?: number; end?: number };
export type RecordedLine = Turn & { start: number; end: number };

// Preserve punctuation and word boundaries from Scribe. Do not send provider speaker IDs to the client.
export function recordedLines(words: unknown, duration: number) {
  if (!Array.isArray(words)) return [];
  const lines: RecordedLine[] = [];
  const speakers = new Map<string, number>();
  let space = '';
  for (const item of words) {
    if (item?.type === 'spacing') {
      space = ' ';
      continue;
    }
    if (item?.type !== 'word' || typeof item.text !== 'string' || !item.text.trim()) continue;
    const { start, end, speaker_id } = item;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= duration || end <= start)
      continue;
    const id = typeof speaker_id === 'string' ? speaker_id : '';
    if (!speakers.has(id)) speakers.set(id, speakers.size);
    const speaker = speakers.get(id)!;
    const last = lines.at(-1);
    const stop = Math.min(end, duration);
    if (
      last &&
      last.speaker === speaker &&
      start - last.end < 0.85 &&
      stop - last.start < 9 &&
      !/[.!?؟。！]$/.test(last.text)
    ) {
      last.text +=
        (space ||
          (/^[\p{L}\p{N}]/u.test(item.text) &&
          /[\p{L}\p{N}]$/u.test(last.text) &&
          !/[\p{Script=Han}\p{Script=Thai}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(item.text)
            ? ' '
            : '')) + item.text.trim();
      last.end = Math.max(last.end, stop);
    } else lines.push({ speaker, text: item.text.trim(), start, end: stop, timing: 'flow' });
    space = '';
  }
  return lines;
}
