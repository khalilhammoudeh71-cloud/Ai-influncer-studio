import type { NativeMessage } from '../../shared/nativeVoice';

// A text final can precede the last audible word by several seconds.
// Without word timings, mark the transcript as approximate and bound it
// to two words per second of confirmed return, excluding vocal cues.
export function heardOpening(text: string, elapsedMs: number, complete = false) {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 500) return;
  const words = text.trim().split(/\s+/);
  const limit = Math.floor(elapsedMs / 500);
  if (complete && words.length <= limit) return;
  const opening = words.slice(0, limit).join(' ');
  if (/[\p{L}\p{N}]/u.test(opening)) return opening.replace(/[,;:…،.]+$/, '') + '…';
}

export class CallTranscript {
  private rows = new Map<string, { role: NativeMessage['role']; text: string; interrupted: boolean; emitted?: string; heardWords?: number; leadMs?: number }>();
  private active = new Set<string>();
  constructor(private commit: (message: NativeMessage) => void, private preview?: (message: NativeMessage) => void, private prefix: string = crypto.randomUUID()) {}
  receive(key: string, role: NativeMessage['role'], content: string, final = true, leadMs = 0) {
    if (!content.trim()) return;
    const id = `${this.prefix}-${role}-${key}`;
    const previous = this.rows.get(id);
    // Text finals describe generated speech. Only corrections can revise
    // a measured interruption, and only within the audible excerpt.
    if (previous?.heardWords !== undefined) return;
    const row = { ...previous, role, text: content, leadMs, interrupted: previous?.interrupted || false };
    this.rows.set(id, row);
    if (role === 'model' && !previous) this.active.add(id);
    const message = { id, role, content: content + (row.interrupted ? '\n[Voice reply interrupted; some text may not have played.]' : '') };
    if (!final && !row.interrupted) { this.preview?.(message); return; }
    if (row.emitted === message.content) return;
    row.emitted = message.content;
    this.commit(message);
  }
  interrupt(excerpt?: { key: string; content: string }, elapsedMs?: number) {
    // Keep the same row ID for later provider corrections. Only estimate
    // a final if a single reply can be attributed to the measured audio.
    const approximate = (id: string, opening: string, text = opening) => {
      const content = opening ? opening + '\n[Voice reply interrupted; approximate excerpt.]'
        : '[Voice reply interrupted before the first confirmed word.]';
      const heardWords = opening ? opening.split(/\s+/).length : 0;
      this.rows.set(id, { role: 'model', text, interrupted: true, emitted: content, heardWords });
      this.commit({ id, role: 'model', content });
    };
    if (excerpt) {
      const id = this.prefix + '-model-' + excerpt.key;
      if (!this.rows.has(id)) approximate(id, excerpt.content);
    }
    for (const id of this.active) {
      const row = this.rows.get(id)!;
      if (!excerpt && elapsedMs !== undefined && Number.isFinite(elapsedMs) && this.active.size === 1) {
        const spokenMs = elapsedMs - (row.leadMs || 0);
        if (spokenMs < 500) { approximate(id, '', row.text); continue; }
        const opening = heardOpening(row.text, spokenMs, true);
        if (opening) { approximate(id, opening, row.text); continue; }
      }
      row.interrupted = true;
      this.receive(id.slice((this.prefix + '-' + row.role + '-').length), row.role, row.text);
    }
    this.active.clear();
  }
  finish(keys?: Iterable<string>) {
    if (!keys) { this.active.clear(); return; }
    for (const key of keys) this.active.delete(`${this.prefix}-model-${key}`);
  }
  correct(key: string, content: string, original?: string) {
    let id = `${this.prefix}-model-${key}`;
    if (!this.rows.has(id) && original) id = [...this.rows].reverse().find(([, row]) => row.role === 'model' && row.text === original)?.[0] || id;
    const row = this.rows.get(id);
    if (!row) return;
    if (row.heardWords !== undefined) {
      // The provider may already have played several more words than
      // reached the avatar. Never extend a measured interruption.
      const n = content.trim().split(/\s+/).length;
      if (!content.trim() || n > row.heardWords) return;
      row.heardWords = n;
      const corrected = content + '\n[Voice reply interrupted; some text may not have played.]';
      if (row.emitted === corrected) return;
      row.emitted = corrected;
      this.commit({id, role:'model', content:corrected});
      return;
    }
    row.interrupted = true;
    this.receive(id.slice(`${this.prefix}-model-`.length), 'model', content);
  }
}
