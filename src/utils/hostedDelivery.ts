import { heardOpening } from './callTranscript';
import { isReaction, type Reaction } from '../../shared/avatarReaction';

// v3 tags are vocal directions. Use them for the face before saving the
// dialogue. Preserve user text, links and unrecognized bracketed content.
const voiceTags = new Map<string, Reaction | undefined>([
  ['laughs','amused'], ['laughing','amused'], ['chuckles','playful'], ['giggles','playful'],
  ['laugh','amused'], ['chuckling','playful'], ['giggle','playful'], ['laughs softly','playful'],
  ['starts laughing','amused'], ['laughs harder','amused'],
  ['gasps','surprised'], ['astonished','surprised'], ['shocked','surprised'], ['delighted','excited'],
  ['sighs in relief','relieved'], ['concern','concerned'], ['anxious','concerned'], ['somber','sad'],
  ['happy','excited'], ['warmly','warm'], ['worried','concerned'],
  ['sorrowful','sad'], ['reassuring',undefined], ['soft',undefined], ['softly',undefined],
  ['gentle',undefined], ['gently',undefined], ['sighs',undefined], ['whispers',undefined],
  ['slow',undefined], ['slowly',undefined], ['pause',undefined], ['short pause',undefined],
  ['long pause',undefined], ['quickly',undefined], ['calm',undefined], ['thoughtful',undefined],
]);
// WebRTC carries no word timestamps. Budget a short lead for an
// audible opening laugh, never for a silent style tag like [gentle].
export function vocalLeadMs(raw: string) {
  if (/^\s*\[(?:laughs(?: harder| softly)?|laughing|starts laughing|laugh)\]/i.test(raw)) return 900;
  return /^\s*\[(?:chuckles|chuckling|giggles|giggle)\]/i.test(raw) ? 500 : 0;
}

export function hostedDelivery(message: string) {
  let reaction: Reaction | undefined;
  const text = message.replace(/\[([a-z ]{1,24})\](?!\()[ \t]*/gi,(match, value: string) => {
    const key = value.toLowerCase().trim();
    if (!isReaction(key) && !voiceTags.has(key)) return match;
    const cue = isReaction(key) ? key : voiceTags.get(key);
    // A late serious cue can correct a light opener. Never let a warm
    // closing tag turn visible worry into a grin.
    if (!reaction || cue === 'alarmed' || cue === 'sad' || cue === 'concerned' || cue === 'serious' ||
        (cue === 'amused' && (reaction === 'warm' || reaction === 'playful' || reaction === 'excited'))) reaction = cue;
    return '';
  }).trim();
  return { text, reaction };
}

// Keep only the opening of one reply. The agent may split a direction like
// "[laughs]" across packets. Preserve the opening until the final response
// in case playback is interrupted between the last delta and the final.
type ReplyPart = { type: 'start' | 'delta' | 'stop'; text: string; event_id: number; response_id?: string };
export class HostedDeliveryStream {
  private active?: { id?: string; event: number; opening: string; cue?: Reaction; stopped: boolean };
  // Final text often arrives well before the last audio packet. Keep the
  // final and streaming identifiers (never the text) until the caller turns.
  private finalized: Array<{ id?: string; event: number }> = [];
  private interrupted: Array<{ id?: string; event: number }> = [];

  // The WebRTC text stream runs ahead of the video. With no word clock,
  // limit an interrupted excerpt to roughly two words per second since the
  // actual return. Never claim that the whole draft played.
  excerpt(elapsedMs: number) {
    const active = this.active;
    if (!active || !Number.isFinite(elapsedMs) || elapsedMs < 500) return;
    let raw = active.opening.replace(/\[[^\]]*$/, '');
    if (!active.stopped || raw.length >= 384) raw = raw.replace(/[\p{L}\p{M}\p{N}'’]+$/u, '');
    const { text } = hostedDelivery(raw);
    const content = heardOpening(text, elapsedMs - vocalLeadMs(raw));
    if (content) return { key: String(active.event), content };
  }

  interruptedEvent(event: number, id?: string) {
    // Use the final row when both a stream and a final ID were retired.
    return this.interrupted.slice().reverse().find(old => id && old.id ? old.id === id : old.event === event)?.event;
  }

  abandon() {
    // A final agent_response can race the caller's interruption. Retain the
    // identifiers only, so it cannot reopen the old sound or expression.
    this.interrupted.push(...this.finalized);
    this.finalized = [];
    if (this.active) this.interrupted.push({ id: this.active.id, event: this.active.event });
    this.interrupted = this.interrupted.slice(-16);
    this.active = undefined;
  }

  canceled(event?: number, id?: string) {
    return this.interrupted.some(old => id && old.id ? old.id === id : old.event === event);
  }

  part(part: ReplyPart) {
    const id = part.response_id;
    if (this.canceled(part.event_id, id)) return;
    if (part.type === 'start') {
      this.active = { id, event: part.event_id, opening: '', stopped: false };
    }
    const active = this.active;
    if (!active || active.stopped || (id && active.id ? active.id !== id : active.event !== part.event_id)) return;
    if (part.type === 'stop') {
      active.stopped = true;
      return;
    }
    if (typeof part.text !== 'string' || !part.text || active.opening.length >= 384) return;
    active.opening += part.text.slice(0, 384 - active.opening.length);
    const { text, reaction } = hostedDelivery(active.opening.replace(/\[[^\]]*$/, ''));
    // A complete vocal direction can be a packet of its own. Send it as
    // soon as it resolves, even if speech has not reached the first word.
    if (!reaction) return /[\p{L}\p{N}]/u.test(text) ? { text } : undefined;
    if (reaction === active.cue) return;
    active.cue = reaction;
    return { reaction };
  }

  finish(event?: number, id?: string) {
    if (event === undefined) this.finalized = [];
    else {
      const match = this.active && (id && this.active.id ? this.active.id === id : this.active.event === event);
      if (match && this.active && this.active.event !== event)
        this.finalized.push({ event: this.active.event, id: this.active.id });
      this.finalized.push({ event, id: id ?? (match ? this.active?.id : undefined) });
      this.finalized = this.finalized.slice(-8);
      if (!match) return;
    }
    const cue = this.active?.cue;
    this.active = undefined;
    return cue;
  }
}
