import { nativeHistory } from './nativeVoice';

// Derive timing only. The caller's words remain in the provider's bounded
// history, never interpolated into instructions or saved as new memories.
export function callContinuity(history: unknown, now = Date.now()) {
  if (!Array.isArray(history)) return '';
  const turns = nativeHistory(history);
  if (!turns.some(turn => turn.role === 'user')) return '';
  const last = history.slice().reverse().find(turn => turn?.role === 'user' &&
    typeof turn.content === 'string' && turn.content.trim());
  const stamp = last?.timestamp;
  const time = stamp instanceof Date ? stamp.getTime() : typeof stamp === 'number' ? stamp :
    typeof stamp === 'string' ? Date.parse(stamp) : NaN;
  const gap = now - time;
  const timing = !Number.isFinite(gap) || gap < 0 ? 'Timing is unknown.' :
    gap < 30 * 60000 ? 'This conversation was active recently.' :
    gap < 86400000 ? 'There has been a break.' :
    'At least a day has passed. Earlier plans and feelings may have changed. Confirm time-sensitive details before relying on them.';
  return '\nReturning caller. ' + timing +
    ' Skip introductions and recaps. Wait for fresh input. If the caller asks to continue, pick up the latest relevant unfinished topic with one concrete detail. If unclear, ask a brief question. Follow a new topic immediately. Never resume a previous action or infer consent.';
}
