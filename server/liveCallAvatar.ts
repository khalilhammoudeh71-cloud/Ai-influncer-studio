import { directions, reactionTicket } from './avatarReaction';
import { randomUUID } from 'node:crypto';
import { AccessToken, RoomConfiguration } from 'livekit-server-sdk';

export function avatarConfig(user: string, env = process.env) {
  const key = env.LEMONSLICE_API_KEY?.trim(),
    url = env.LIVEKIT_URL?.trim();
  const apiKey = env.LIVEKIT_API_KEY?.trim(),
    secret = env.LIVEKIT_API_SECRET?.trim();
  const enabled = env.CALL_AVATAR_USER_IDS?.split(',').map((s) => s.trim());
  if (
    !key ||
    !url ||
    !apiKey ||
    !secret ||
    !/^wss:\/\/[a-zA-Z0-9.-]+(:\d+)?\/?$/.test(url) ||
    !(enabled?.includes(user) || enabled?.includes('*'))
  )
    return;
  const model = env.LEMONSLICE_MODEL?.trim();
  if (model && !['flash', 'pro', 'cwm-1', 'cwm-1-lite'].includes(model)) return;
  return { user, key, url, apiKey, secret, model: model || undefined };
}

type Config = NonNullable<ReturnType<typeof avatarConfig>>;
type AvatarFrame = { image: string; aspect: string; audioSampleRate?: 24000; fastRelay?: boolean };
export function validAvatarFrame(body: unknown): body is AvatarFrame {
  if (!body || typeof body !== 'object') return false;
  const { image, aspect, audioSampleRate, fastRelay } = body as Record<string, unknown>;
  return (
    (fastRelay === undefined || typeof fastRelay === 'boolean') &&
    (audioSampleRate === undefined || audioSampleRate === 24000) &&
    typeof image === 'string' &&
    image.length > 32 &&
    image.length <= 3_500_000 &&
    /^\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(image) &&
    typeof aspect === 'string' &&
    ['2x3', '9x16', '1x1'].includes(aspect)
  );
}

// Room names are unguessable and unique to this one call. Only the renderer
// can publish. The browser never receives either service's long-lived key.
export async function startAvatar(
  config: Config,
  frame: AvatarFrame,
  request = fetch,
  onViewer?: (viewer: { url: string; token: string }) => void,
) {
  const room = 'studio-avatar-' + randomUUID();
  const ticket = (publish: boolean) => {
    const token = new AccessToken(config.apiKey, config.secret, {
      identity: publish ? 'performer' : 'viewer',
      ttl: 180,
    });
    token.addGrant({
      room,
      roomJoin: true,
      canPublish: publish,
      canSubscribe: !publish,
      canPublishData: false,
    });
    // Either participant can create the room. LiveKit uses the first join's settings.
    token.roomConfig = new RoomConfiguration({ syncStreams: true });
    return token.toJwt();
  };
  const [renderer, token] = await Promise.all([ticket(true), ticket(false)]);
  onViewer?.({ url: config.url, token });
  const response = await request('https://lemonslice.com/api/liveai/sessions', {
    method: 'POST',
    headers: { 'X-API-Key': config.key, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(20000),
    body: JSON.stringify({
      transport_type: 'websocket-livekit',
      livekit_properties: { livekit_url: config.url, livekit_token: renderer, simulcast: true },
      agent_image_base64: frame.image,
      aspect_ratio: frame.aspect,
      edit_image: false,
      model: config.model,
      ...directions('neutral'),
      audio_sample_rate: frame.audioSampleRate ?? 16000,
      // One shared packet of headroom on quick routes. Preserve three
      // packets on constrained or unknown routes and old relay defaults.
      audio_buffer_size: frame.audioSampleRate === 24000 ? (frame.fastRelay ? 0.02 : 0.06) : undefined,
      idle_timeout: 60,
      action_engine: config.model?.startsWith('cwm-') ? 'natural' : undefined,
    }),
  });
  if (!response.ok) throw Error('Session unavailable');
  const { websocket_address: socket, session_id } = await response.json();
  if (typeof socket !== 'string' || new URL(socket).protocol !== 'wss:')
    throw Error('Missing avatar connection');
  const control = reactionTicket(config, session_id);
  return { url: config.url, token, socket,
    ...(frame.audioSampleRate ? { audioSampleRate: frame.audioSampleRate } : {}),
    ...(control ? {reactionTicket:control} : {}) };
}
