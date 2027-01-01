import type { NativeMessage } from '../../shared/nativeVoice';

// A text final can precede the last audible word by several seconds.
// Without word timings, mark the transcript as approximate and bound it
// to two words per second of confirmed return, at most twenty words.
export function heardOpening(text: string, elapsedMs: number, complete = false) {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 500) return;
  const words = text.trim().split(/\s+/);
  const limit = Math.min(20, Math.floor(elapsedMs / 500));
  if (complete && words.length <= limit) return;
  const opening = words.slice(0, limit).join(' ');
  if (/[\p{L}\p{N}]/u.test(opening)) return opening.replace(/[,;:…،.]+$/, '') + '…';
}

export class CallTranscript {
  private rows = new Map<string, { role: NativeMessage['role']; text: string; interrupted: boolean; emitted?: string }>();
  private active = new Set<string>();
  constructor(private commit: (message: NativeMessage) => void, private preview?: (message: NativeMessage) => void, private prefix: string = crypto.randomUUID()) {}
  receive(key: string, role: NativeMessage['role'], content: string, final = true) {
    if (!content.trim()) return;
    const id = `${this.prefix}-${role}-${key}`;
    const previous = this.rows.get(id);
    const row = { ...previous, role, text: content, interrupted: previous?.interrupted || false };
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
      const content = opening + '\n[Voice reply interrupted; approximate excerpt.]';
      this.rows.set(id, { role: 'model', text, interrupted: true, emitted: content });
      this.commit({ id, role: 'model', content });
    };
    if (excerpt) {
      const id = this.prefix + '-model-' + excerpt.key;
      if (!this.rows.has(id)) approximate(id, excerpt.content);
    }
    for (const id of this.active) {
      const row = this.rows.get(id)!;
      if (!excerpt && elapsedMs !== undefined && this.active.size === 1 && !row.interrupted) {
        const opening = heardOpening(row.text, elapsedMs, true);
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
    row.interrupted = true;
    this.receive(id.slice(`${this.prefix}-model-`.length), 'model', content);
  }
}
