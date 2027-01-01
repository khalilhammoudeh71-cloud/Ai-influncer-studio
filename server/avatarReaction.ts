import { createHmac, timingSafeEqual } from 'node:crypto';
import { isReaction, type Reaction } from '../shared/avatarReaction';

const moods: Record<Reaction, string> = {
  neutral: 'Relax the cheeks and mouth into a neutral, attentive expression. Let any smile fade completely.',
  relieved: 'The tension lifts. Let the shoulders drop on an exhale, soften the brow, then allow a small smile of relief.',
  skeptical: 'A questioning look, one eyebrow slightly raised, lips relaxed. Listen with interest.',
  shy: 'Glance down briefly, with a small bashful smile, then return to eye contact.',
  warm: 'Soften the eyes. Let a small warm smile appear briefly and ease away.',
  amused: 'Eyes crinkle as a genuine grin builds. A brief chuckle moves the shoulders, then relax.',
  playful: 'A teasing eyebrow lift and a quick sideways smile, then soften.',
  surprised: 'Widen the eyes, lift the brows and lean back slightly for a moment, then settle.',
  excited: 'Light up with a bright spontaneous smile, lively eyes and a little forward movement.',
  curious: 'Lean in a little, tilt the head and raise one eyebrow with interest. Relax the mouth.',
  alarmed: 'Speak with serious concern. Stay unsmiling, eyes focused, inner brows pinched together.',
  concerned: 'Lean slightly forward, genuinely worried and unsmiling, brows drawn together, mouth corners lowered.',
  sad: 'Stay unsmiling. Soften the gaze, lift the inner brows and dip the chin with quiet empathy.',
  serious: 'Stay unsmiling with steady eye contact, relaxed lips and a composed posture.',
};
// Both prompts persist until replaced. Keep momentary hand gestures out of
// resting directions, particularly when returning to neutral after every turn.
const posture = 'Hands resting low. Let shoulders and torso move freely.';
const framing = 'Keep the original outfit, camera distance and framing. Keep the entire visible subject in frame.';
export function directions(cue: Reaction) {
  const listening = cue === 'alarmed'
    ? 'Startled, eyes widen briefly and shoulders draw back. Settle into unsmiling concern, brows drawn together, lips closed.'
    : moods[cue];
  const motion = cue === 'neutral'
    ? 'Breathe gently through the shoulders. Occasionally shift weight or glance aside, then return to eye contact. Pause between movements.'
    : cue === 'sad' || cue === 'concerned'
      ? 'One slow nod, then stillness and steady eye contact. Breathe naturally.'
      : cue === 'relieved'
        ? 'Hold a soft gaze and let the movement settle.'
        : 'Breathe and blink naturally. Relax after the first movement.';
  return {
    agent_prompt: [moods[cue], posture,
      'Speak naturally. Let the eyes lead a slight head turn. Settle between phrases without repeating the gesture.', framing].join(' '),
    agent_idle_prompt: [listening, posture, 'Listen silently.', motion, framing].join(' '),
  };
}

// The session and control requests can land on different serverless instances.
// Authenticate the session, account and expiry without accepting a callback URL.
type Credentials = { user: string; secret: string; key: string };
const sessionPattern = /^[a-zA-Z0-9_-]{1,128}$/;
function signature({secret, user}: Credentials, scope: string) {
  return createHmac('sha256',secret).update(JSON.stringify(['studio-avatar-reaction-v1',user,scope])).digest('base64url');
}
export function reactionTicket(config: Credentials, session: unknown, now = Date.now()) {
  if (typeof session !== 'string' || !sessionPattern.test(session)) return;
  const scope = session + '.' + (now + 30 * 60_000);
  return scope + '.' + signature(config,scope);
}

export async function changeReaction(config: Credentials, body: unknown, request = fetch) {
  if (!body || typeof body !== 'object') return 400;
  const {reaction, reactionTicket: ticket} = body as Record<string,unknown>;
  if (!isReaction(reaction) || typeof ticket !== 'string' || ticket.length > 200) return 400;
  const [session, expiry, mac, ...extra] = ticket.split('.');
  if (extra.length || !sessionPattern.test(session) || !/^\d{1,16}$/.test(expiry) || Number(expiry) <= Date.now() ||
    !/^[a-zA-Z0-9_-]{43}$/.test(mac || '') ||
    !timingSafeEqual(Buffer.from(mac),Buffer.from(signature(config,session+'.'+expiry)))) return 403;
  const {agent_prompt, agent_idle_prompt} = directions(reaction);
  const signal = AbortSignal.timeout(2000);
  try {
    const accepted = await Promise.all([
      {event:'update-agent-prompt', agent_prompt},
      {event:'update-idle-prompt', idle_prompt:agent_idle_prompt},
    ].map(async event => {
      const response = await request('https://lemonslice.com/api/liveai/sessions/'+session+'/control', {
        method:'POST', redirect:'error', signal,
        headers:{'X-API-Key':config.key, 'Content-Type':'application/json'},
        body:JSON.stringify(event),
      });
      await response.body?.cancel();
      return response.ok;
    }));
    return accepted.every(Boolean) ? 204 : 503;
  } catch { return 503; }
}
