import type { ReelLine } from '../../shared/callReel';
import type { ConversationRecord } from './conversationContinuity';
import { sampleRate, type Timeline } from './conversationTimeline';

export type Call = { id: string; date: number; lines: ReelLine[] };

export function voiceCalls(records: ConversationRecord[]) {
  const calls: Call[] = [];
  let previous = 0;
  let group = '';
  for (const entry of records) {
    const date = new Date(entry.timestamp).getTime();
    if (entry.type !== 'text' || !Number.isFinite(date)) continue;
    const id = typeof entry.callId === 'string' ? entry.callId : '';
    if (entry.source !== 'voice' && !id) {
      if (entry.source === 'text') group = '';
      continue;
    }
    if (entry.role !== 'user' && entry.role !== 'persona') continue;
    if (
      entry.reelExclude ||
      /\[Voice reply interrupted|Proposed only\. Open Super Agent|^Image submission unconfirmed|^Say the full image request/i.test(
        entry.content
      )
    )
      continue;
    const text = (entry.role === 'persona' ? entry.content.replace(/\[[^\]\n]{1,65}\]/g, '') : entry.content)
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;
    // Older Studio calls didn't store a call ID. Keep adjacent voice turns together.
    const key = id || entry.id.match(/^(.{8,}?)-(?:user|model)-/)?.[1] || 'legacy';
    if (!calls.length || key !== group || (!id && date - previous > 5 * 60000)) {
      calls.push({ id: entry.id, date, lines: [] });
    }
    group = key;
    previous = date;
    calls[calls.length - 1].lines.push({ text, speaker: entry.role === 'persona' ? 0 : 1, timing: 'flow' });
  }
  return calls.reverse();
}

export function seconds(line: ReelLine) {
  if (line.start !== undefined && line.end !== undefined) return line.end - line.start;
  return Math.max(0.6, line.text.split(/\s+/).length / 2.65, line.text.length / 18);
}

// Score contiguous exchanges. Prefer a clear hook, a change of speaker and a complete closing thought.
// Never reorder dialogue to make a clip seem more dramatic.
export function highlights(lines: ReelLine[], target: number) {
  const total = lines.reduce((n, line) => n + seconds(line) + 0.18, 0.42);
  if (lines.length && total <= target) return [{ start: 0, end: lines.length - 1, score: 0, length: total }];
  const ranked: { start: number; end: number; score: number; length: number }[] = [];
  for (let start = 0; start < lines.length; start++) {
    let length = 0.6,
      changes = 0,
      score = 0;
    for (let i = start; i < lines.length && i < start + 60; i++) {
      const line = lines[i];
      length += seconds(line) + (i === start ? 0 : 0.18);
      if (length > target * 1.2 && i > start) break;
      if (i > start && lines[i - 1].speaker !== line.speaker) changes++;
      const text = line.text;
      if (i === start) {
        score += /[?؟？]/.test(text) ? 4 : 0;
        if (/^(hi|hey|hello|ok(ay)?|yeah|uh|um)\b/i.test(text) && text.length < 24) score -= 5;
        if (/\b(why|how|secret|imagine|never|actually|first|nobody|best|worst)\b/i.test(text)) score += 2;
      }
      const quality =
        score +
        Math.min(4, changes * 2.5) +
        (text.length > 16 ? 1 : 0) +
        (/[.!。！]$/.test(text) ? 1 : 0) -
        Math.abs(length / target - 1) * 6 -
        (/[?؟？]$/.test(text) ? 2 : 0);
      if (changes || lines[start].speaker === 0) ranked.push({ start, end: i, score: quality, length });
    }
  }
  const selected: typeof ranked = [];
  for (const clip of ranked.sort((a, b) => b.score - a.score)) {
    if (selected.every((s) => s.end < clip.start || clip.end < s.start)) selected.push(clip);
    if (selected.length === 3) break;
  }
  if (!selected.length && lines.length)
    selected.push({ start: 0, end: 0, score: 0, length: seconds(lines[0]) });
  return selected;
}

export function cutTake(source: Float32Array, line: ReelLine) {
  const first = Math.round((line.start ?? -1) * sampleRate),
    last = Math.round((line.end ?? -1) * sampleRate);
  if (!Number.isFinite(first + last) || first < 0 || last <= first || last > source.length)
    throw Error('Check the start and end of each selected line.');
  const data = source.slice(first, last);
  const fade = Math.min(Math.floor(data.length / 2), Math.round(0.005 * sampleRate));
  for (let i = 0; i < fade; i++) {
    data[i] *= i / fade;
    data[data.length - i - 1] *= i / fade;
  }
  return data;
}

export function captions(plan: Timeline) {
  return plan.cues.flatMap((cue, idx) => {
    const parts: string[] = [];
    for (const word of cue.text.trim().split(/\s+/)) {
      for (const chunk of word.match(/.{1,29}/gu) ?? []) {
        const prev = parts.at(-1);
        if (prev && (prev + ' ' + chunk).length <= 30 && prev.split(' ').length < 6)
          parts[parts.length - 1] += ' ' + chunk;
        else parts.push(chunk);
      }
    }
    let cursor = cue.start;
    const end = Math.min(cue.end, plan.cues[idx + 1]?.start ?? cue.end);
    const unit = (end - cue.start) / parts.reduce((n, s) => n + s.length, 0);
    return parts.map((text) => {
      const start = cursor;
      cursor += unit * text.length;
      return { start, end: cursor, text, speaker: cue.speaker };
    });
  });
}

function stamp(time: number) {
  const ms = Math.round(time * 1000);
  return (
    [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60]
      .map((n) => String(n).padStart(2, '0'))
      .join(':') +
    ',' +
    String(ms % 1000).padStart(3, '0')
  );
}

export function subtitles(plan: Timeline) {
  return (
    captions(plan)
      .map((c, i) => [i + 1, stamp(c.start) + ' --> ' + stamp(c.end), c.text].join('\n'))
      .join('\n\n') + '\n'
  );
}
