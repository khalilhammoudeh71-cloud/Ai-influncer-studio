import { createHmac, timingSafeEqual } from 'node:crypto';
import { isReaction, type AvatarCue } from '../shared/avatarReaction';

// The prompt renderer responds to the character's general demeanor. Give
// each moment a listening expression and a related speaking posture instead
// of asking it to repeat a sequence of movements throughout the turn.
const moods: Record<AvatarCue, { listen: string; speak: string }> = {
  attentive: {
    listen: 'Leans slightly forward from the waist, shoulders angled toward the caller. A small nod, focused eyes and resting lips.',
    speak: 'Attentive, torso turned toward the listener, shoulders loose and eyes focused.',
  },
  neutral: {
    listen: 'Quietly attentive, lips at rest. Let any smile fade completely. Relaxed shoulders, natural blinks and occasional shifts of gaze.',
    speak: 'At ease in conversation, expressive eyes, relaxed mouth between phrases. Natural shifts of weight through the shoulders and upper body.',
  },
  relieved: {
    listen: 'Visibly relieved. Leans back on an exhale, shoulders dropping as the brow relaxes.',
    speak: 'Reassured and at ease, shoulders relaxing back, eyes softening into a small smile.',
  },
  skeptical: {
    listen: 'Doubtful, leaning slightly back with an eyebrow raised and lips gently pressed.',
    speak: 'Questioning and unconvinced, a sideways look and an inquisitive tilt of the head.',
  },
  shy: {
    listen: 'Bashful, eyes lowered briefly and shoulders soft, a shy half smile.',
    speak: 'A little self-conscious, looking back up with a fleeting smile.',
  },
  warm: {
    listen: 'Kind and receptive, gentle eye contact, shoulders relaxed and mouth at ease.',
    speak: 'Warm and sincere, soft eyes, an easy tilt toward the listener and a fleeting smile.',
  },
  amused: {
    listen: 'Delighted by a joke, shoulders lift together as the torso rocks back slightly, eyes crinkle and cheeks lift.',
    speak: 'Genuinely laughing, eyes creased and cheeks lifted, a brief chuckle through the shoulders and upper body.',
  },
  playful: {
    listen: 'In on the joke, a knowing look with lifted brows and an off-center grin.',
    speak: 'Playfully teasing, a quick side glance, a small shoulder tilt and a wry smile.',
  },
  surprised: {
    listen: 'Suddenly surprised, eyes wide, brows high, upper body drawn back.',
    speak: 'Still amazed, bright alert eyes and a forward shift of the shoulders as curiosity takes over.',
  },
  excited: {
    listen: 'Delighted by good news, eyes lighting up, lifting out of a relaxed posture.',
    speak: 'Animated and joyful, a bright spontaneous smile with an energetic lean toward the listener.',
  },
  curious: {
    listen: 'Intrigued, head angled slightly, brows raised, leaning in to catch the details.',
    speak: 'Engaged and curious, alert eye contact with a gentle turn of the shoulders.',
  },
  alarmed: {
    listen: 'Sudden shock and concern. Eyes widen, shoulders pull back as the torso recoils. Visibly unsmiling and alert.',
    speak: 'Urgent concern, visibly worried and unsmiling, brows drawn tight, leaning forward with focused eyes.',
  },
  concerned: {
    listen: 'Deeply concerned and unsmiling, furrowed brow, mouth corners lowered and shoulders drawn in.',
    speak: 'Genuinely worried and unsmiling, leaning toward the listener with steady eyes and a knitted brow.',
  },
  sad: {
    listen: 'Moved by sad news, unsmiling, eyes lowered, chin dipping and shoulders sinking.',
    speak: 'Quiet empathy and sadness, unsmiling, inner brows lifted, soft eye contact and subdued posture.',
  },
  serious: {
    listen: 'Sober and attentive, unsmiling, posture straightening, eyes steadily focused.',
    speak: 'Serious and composed, unsmiling with deliberate head movement and grounded shoulders.',
  },
};
const framing = 'Hands resting low. Keep the original outfit, camera distance and framing.';
export function directions(cue: AvatarCue) {
  return {
    agent_prompt: [moods[cue].speak, framing].join(' '),
    agent_idle_prompt: ['Listening silently.', moods[cue].listen, framing].join(' '),
  };
}

// CWM uses one-shot actions, not the prompt channel. Only allow fixed
// actions suitable during speech. The natural engine resumes afterwards.
const actions: Record<AvatarCue, string> = {
  attentive: 'listen',
  neutral: 'clear_action', relieved: 'move_subtle', skeptical: 'raise_eyebrow',
  shy: 'glance_down', warm: 'move_subtle', amused: 'laugh', playful: 'glance_sideways',
  surprised: 'raise_eyebrow', excited: 'excited', curious: 'lean_slow',
  alarmed: 'lean_strong', concerned: 'lean_slow', sad: 'glance_down', serious: 'lean_long',
};

// The session and control requests can land on different serverless instances.
// Authenticate the session, account and expiry without accepting a callback URL.
type Credentials = { user: string; secret: string; key: string; model?: string };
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
  if ((reaction !== 'attentive' && !isReaction(reaction)) || typeof ticket !== 'string' || ticket.length > 200) return 400;
  const [session, expiry, mac, ...extra] = ticket.split('.');
  if (extra.length || !sessionPattern.test(session) || !/^\d{1,16}$/.test(expiry) || Number(expiry) <= Date.now() ||
    !/^[a-zA-Z0-9_-]{43}$/.test(mac || '') ||
    !timingSafeEqual(Buffer.from(mac),Buffer.from(signature(config,session+'.'+expiry)))) return 403;
  const {agent_prompt, agent_idle_prompt} = directions(reaction);
  const signal = AbortSignal.timeout(2000);
  try {
    const events = config.model?.startsWith('cwm-') ? [
      {event:'action', action:actions[reaction]},
    ] : [
      {event:'update-agent-prompt', agent_prompt},
      {event:'update-idle-prompt', idle_prompt:agent_idle_prompt},
    ];
    const accepted = await Promise.all(events.map(async event => {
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
