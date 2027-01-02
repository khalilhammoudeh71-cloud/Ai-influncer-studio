import { createHmac, timingSafeEqual } from 'node:crypto';
import { canGesture, isReaction, poseCount, type AvatarCue } from '../shared/avatarReaction';

// The prompt renderer responds to the character's general demeanor. Give
// each moment a listening expression and a related speaking posture instead
// of asking it to repeat a sequence of movements throughout the turn.
type Posture = { listen: string; speak: string };
const moods: Record<AvatarCue, Posture> = {
  conversational: {
    listen: 'At ease, eyes meeting the caller, shoulders loose and lips resting.',
    speak: 'Animated conversationalist. A single expressive shrug through both shoulders punctuates the point, settling back into easy eye contact.',
  },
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
    speak: 'Visibly relieved. Leans back with a deep exhale, shoulders drop, eyes soften into a small smile.',
  },
  skeptical: {
    listen: 'Doubtful, leaning slightly back with an eyebrow raised and lips gently pressed.',
    speak: 'Questioning and unconvinced, leaning back with a sideways look and an inquisitive tilt of the head.',
  },
  shy: {
    listen: 'Bashful, eyes lowered briefly and shoulders soft, a shy half smile.',
    speak: 'A little self-conscious, turning one shoulder inward and looking back up with a fleeting smile.',
  },
  warm: {
    listen: 'Kind and receptive, gentle eye contact, shoulders relaxed and mouth at ease.',
    speak: 'Warm and sincere, shoulders open toward the listener as a fleeting smile reaches the eyes.',
  },
  amused: {
    listen: 'Delighted by a joke, shoulders lift together as the torso rocks back slightly, eyes crinkle and cheeks lift.',
    speak: 'Laughing freely, shoulders and upper body rocking back with the laugh, cheeks high and eyes crinkling.',
  },
  playful: {
    listen: 'In on the joke, a knowing look with lifted brows and an off-center grin.',
    speak: 'Playfully teasing, a smile in the eyes and a brief shoulder tilt with a soft chuckle.',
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
    speak: 'Genuinely worried and unsmiling. Both shoulders move forward in a deliberate lean toward the caller, brow knitted.',
  },
  sad: {
    listen: 'Moved by sad news, unsmiling, eyes lowered, chin dipping and shoulders sinking.',
    speak: 'Quiet empathy and sadness, unsmiling. Shoulders sink on a long exhale, inner brows lift, eye contact softens.',
  },
  serious: {
    listen: 'Sober and attentive, unsmiling, posture straightening, eyes steadily focused.',
    speak: 'Serious and composed, unsmiling with deliberate head movement and grounded shoulders.',
  },
};
// Give repeated conversational beats a different physical emphasis. Keep
// each variation tied to a new cue, never a repeating idle animation.
const alternatives: Partial<Record<AvatarCue, [Posture, Posture]>> = {
  alarmed: [
    { listen: 'Startled and unsmiling. Chin draws back, shoulders lift, brows high.',
      speak: 'Urgent and unsmiling. Upper torso straightens, gaze fixed on the caller, forehead creased.' },
    { listen: 'Eyes widen in shock, unsmiling. A sharp inhale lifts the chest.',
      speak: 'Unsmiling, worried and intent. One shoulder turns forward, forehead tense as the head dips.' },
  ],
  relieved: [
    { listen: 'A visible exhale releases the shoulders. Eyes close briefly in relief.',
      speak: 'Leans back to one side, tension leaving the shoulders, eyes reopening into a grateful smile.' },
    { listen: 'Relief washes over the face. Chin dips, a small smile appears.',
      speak: 'A long breath out, shoulders easing apart. Warm eye contact and a slow nod of relief.' },
  ],
  excited: [
    { listen: 'Elated. Chest lifts with a surprised breath, bright eyes.',
      speak: 'Leans in eagerly with a quick lift of the shoulders, smiling broadly.' },
    { listen: 'Eyes widen in delight, head tilts back, shoulders open.',
      speak: 'Enthusiastic, torso turning with a buoyant nod, eyes sparkling.' },
  ],
  surprised: [
    { listen: 'Taken aback, brows lifting sharply, chin withdrawing.',
      speak: 'Incredulous. Torso rotates toward the caller, eyebrows still high.' },
    { listen: 'Eyes open wide as the shoulders pull up in surprise.',
      speak: 'Amazed and taking it in. Leans back, eyes wide and questioning.' },
  ],
  skeptical: [
    { listen: 'A dubious squint and a slow sideways turn, lips pressed.',
      speak: 'Skeptical, weight shifted over one shoulder, chin tilted up.' },
    { listen: 'Quiet disbelief, brows drawn together, shoulders drawing back.',
      speak: 'Leans forward to question the detail, one brow raised.' },
  ],
  shy: [
    { listen: 'Bashful, eyes flick down as the chin lowers.',
      speak: 'A shy smile, a small lift of one shoulder as eye contact returns.' },
    { listen: 'Eyes lower briefly, shoulders draw together in a bashful pause.',
      speak: 'A hesitant lean to the side, eyes glancing back with a gentle smile.' },
  ],
  conversational: [
    { listen: 'Comfortable, shoulders settling with an easy breath, gaze steady, lips at rest.',
      speak: 'Turns the torso, leading with the left shoulder. The chin lifts with an open, animated expression.' },
    { listen: 'Relaxed and present, head level, attentive eyes and resting lips.',
      speak: 'Shifts weight onto the other hip. The right shoulder dips as the head tilts thoughtfully, gaze on the caller.' },
  ],
  attentive: [
    { listen: 'Still and intent, head tipped toward the voice, chin slightly lowered. Steady eyes, lips at rest.',
      speak: 'Engaged, chin lifting slightly into direct eye contact, shoulders settling.' },
    { listen: 'Upright and alert, shoulders settling back, a slight lift of the brows, mouth relaxed.',
      speak: 'Responsive and focused, a slight shift of weight forward, relaxed brow.' },
  ],
  neutral: [
    { listen: 'At rest, lips relaxed, gaze briefly drifting aside and returning. Easy breathing through relaxed shoulders.',
      speak: 'Conversational, shifting weight to one side, eyes engaged and mouth resting between phrases.' },
    { listen: 'Calm, head level, relaxed mouth and shoulders settling gently with a breath.',
      speak: 'Casual and present, an easy change of head angle with the cadence of the words.' },
  ],
  amused: [
    { listen: 'Caught off guard by the joke, eyes narrowing with delight, cheeks lifting as the shoulders bounce briefly.',
      speak: 'A spontaneous laugh, leaning forward briefly with crinkled eyes and a short shake of the shoulders.' },
    { listen: 'Delighted, head tipping to one side as a broad grin reaches the eyes, a brief lift through the chest.',
      speak: 'Laughing with eyes squeezed slightly and cheeks high, head tipping back briefly as shoulders relax.' },
  ],
  playful: [
    { listen: 'Quietly amused, a small sideways look and one lifted brow, lips curling at one corner.',
      speak: 'A light chuckle, a small head tilt and a knowing look back toward the listener.' },
    { listen: 'Sharing a joke, a fleeting half smile and gentle dip of the chin.',
      speak: 'Wry amusement, one brow up, smiling eyes and a tiny sideways shift of the shoulders.' },
  ],
  warm: [
    { listen: 'Receptive, soft direct gaze, breathing evenly with relaxed shoulders.',
      speak: 'Leans closer with the left shoulder forward, chin lifting into a warm smile.' },
    { listen: 'Kind, head gently angled to one side with a relaxed mouth and soft eyes.',
      speak: 'Affectionate, rocks back as the right shoulder relaxes, nodding once.' },
  ],
  curious: [
    { listen: 'Interested, shoulders turned slightly, eyes fixed on the caller, brows lifting.',
      speak: 'Inquisitive, brings the left shoulder forward, one eyebrow raised as the head tilts.' },
    { listen: 'Intrigued, chin lifting from a thoughtful pause, gaze returning to the caller.',
      speak: 'Curious, straightens the upper body and turns the right shoulder toward the caller, eyes bright.' },
  ],
  concerned: [
    { listen: 'Worried and unsmiling, leaning forward with knitted brows, lips pressed together, corners down.',
      speak: 'Concerned and unsmiling. Leans in with the left shoulder forward, head tilting in empathy and eyes steady.' },
    { listen: 'Uneasy and unsmiling. Mouth corners down, chin lowered, attentive eyes under a knitted brow.',
      speak: 'Visibly concerned and unsmiling, straightens as the right shoulder draws back, eyes soft and inner brows raised.' },
  ],
  serious: [
    { listen: 'Serious and unsmiling, lips pressed together, shoulders level and eyes attentive.',
      speak: 'Sober and unsmiling. Leans forward over the left shoulder, steady eye contact and a single nod.' },
    { listen: 'Solemn and unsmiling, chin slightly lowered and shoulders angled toward the caller.',
      speak: 'Composed and unsmiling. Straightens the torso, right shoulder rolling back as the chin rises.' },
  ],
  sad: [
    { listen: 'Sad and unsmiling, eyes softening, inner brows rising, head still as shoulders drop.',
      speak: 'Grieving and unsmiling, the left shoulder draws inward as the chin lowers. A slow return to eye contact.' },
    { listen: 'Quiet sadness, unsmiling, slight inward curl of the shoulders, gaze briefly downward.',
      speak: 'Moved and unsmiling, leans forward, right shoulder sinking with an exhale, eyes soft.' },
  ],
};
const framing = 'Hands resting low. Keep the original outfit, camera distance and framing.';
const emphasis = [
  'One shoulder opens as a forearm sweeps out once at waist level, then rests.',
  'A turn of the torso, one palm opens briefly at chest level once, then drops.',
  'The shoulders lift with a single low outward forearm beat and relax.',
];
const closeEmphasis = [
  'The left shoulder comes forward in a clear diagonal lean, then settles back.',
  'An expressive lift through both shoulders and chest with a small head tilt, then release.',
  'Turns the upper body to one side, the right shoulder drawing back, then faces the caller again.',
];
// In a head-and-shoulders portrait a change of weight at the hip can be
// invisible. Lead with the part in frame, even for a one-sentence reply.
const portraitSpeech: Partial<Record<AvatarCue, string[]>> = {
  conversational: [
    'One shoulder rolls forward as the head tips toward the caller, eyes engaged.',
    'The upper body turns slightly left, chin lifting as the shoulders open.',
    'A relaxed shoulder dip to the right with an expressive lift of the brows.',
  ],
  warm: [
    'Leans in with open shoulders, a soft smile reaching the eyes.',
    'Left shoulder eases down with a warm nod and gentle eye contact.',
    'Right shoulder angles toward the caller as the head tilts affectionately.',
  ],
  curious: [
    'Upper body inclines forward in interest, brows lifted.',
    'Left shoulder rises with a questioning head tilt, focused eyes.',
    'Right shoulder draws back as the chin lifts in curiosity.',
  ],
};
const portraitAttention = [
  'Shoulders angle forward in concentration, eyes steady, lips at rest.',
  'One small nod of recognition as the left shoulder eases back, lips resting.',
  'Straightens the upper body, shoulders opening with a quiet breath, attentive gaze and relaxed lips.',
];
export function directions(cue: AvatarCue, pose = 0, gesture = false, closeUp = false) {
  const posture = alternatives[cue]?.[pose - 1] ?? moods[cue];
  const speak = closeUp ? portraitSpeech[cue]?.[pose] ?? posture.speak : posture.speak;
  const listen = closeUp && cue === 'attentive' ? portraitAttention[pose] : posture.listen;
  const speaking = gesture && canGesture(cue)
    ? [cue === 'curious' ? 'Inquisitive, brows raised.' : cue === 'warm' ? 'Warm, kind eyes.' : 'Animated, direct gaze.',
       closeUp ? closeEmphasis[pose] : emphasis[pose],
       closeUp ? framing : 'Keep the original outfit, camera distance and framing.'].join(' ')
    : [speak, cue === 'conversational' && !closeUp ? 'Hands resting low between gestures. Keep the original outfit, camera distance and framing.' : framing].join(' ');
  return {
    agent_prompt: speaking,
    agent_idle_prompt: ['Listening silently.', listen, framing].join(' '),
  };
}

// CWM uses one-shot actions, not the prompt channel. Only allow fixed
// actions suitable during speech. The natural engine resumes afterwards.
const actions: Record<AvatarCue, string> = {
  conversational: 'move_subtle',
  attentive: 'listen',
  neutral: 'clear_action', relieved: 'move_subtle', skeptical: 'raise_eyebrow',
  shy: 'glance_down', warm: 'move_subtle', amused: 'laugh', playful: 'glance_sideways',
  surprised: 'raise_eyebrow', excited: 'excited', curious: 'lean_slow',
  alarmed: 'lean_strong', concerned: 'lean_slow', sad: 'glance_down', serious: 'lean_long',
};
const alternateActions: Partial<Record<AvatarCue, [string, string]>> = {
  conversational: ['lean_slow','move_more'], serious: ['listen','lean_slow'],
  attentive: ['lean_slow','move_subtle'], curious: ['raise_eyebrow','listen'],
  playful: ['raise_eyebrow','move_subtle'], warm: ['listen','lean_slow'],
  concerned: ['listen','lean_long'], sad: ['lean_slow','listen'],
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
  const {reaction, reactionTicket: ticket, pose = 0, gesture = false, closeUp} = body as Record<string,unknown>;
  if (typeof pose !== 'number' || !Number.isInteger(pose) || pose < 0 || pose >= poseCount) return 400;
  if ((reaction !== 'attentive' && reaction !== 'conversational' && !isReaction(reaction)) ||
      typeof ticket !== 'string' || ticket.length > 200) return 400;
  const [session, expiry, mac, ...extra] = ticket.split('.');
  if (extra.length || !sessionPattern.test(session) || !/^\d{1,16}$/.test(expiry) || Number(expiry) <= Date.now() ||
    !/^[a-zA-Z0-9_-]{43}$/.test(mac || '') ||
    !timingSafeEqual(Buffer.from(mac),Buffer.from(signature(config,session+'.'+expiry)))) return 403;
  const accent = gesture === true && canGesture(reaction);
  const {agent_prompt, agent_idle_prompt} = directions(reaction, pose, accent, closeUp === true);
  const signal = AbortSignal.timeout(2000);
  try {
    const emphasisAction = closeUp === true ? ['lean_slow','move_more','lean_long'][pose] : 'move_more';
    const events = config.model?.startsWith('cwm-') ? [
      {event:'action', action:accent ? emphasisAction : alternateActions[reaction]?.[pose - 1] ?? actions[reaction]},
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
