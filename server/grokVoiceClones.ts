import { createHash } from 'node:crypto';
import { grokVoiceId } from '../shared/grokVoice';
import type { CloneResult } from '../shared/personaVoiceLifecycle';
import { GrokVoiceError, verifyGrokClone } from './grokNativeVoice';

type Store = {
  get(owner: string, key: string): Promise<CloneResult | undefined>;
  claim(owner: string, key: string, value: CloneResult): Promise<boolean>;
  replace(owner: string, key: string, previous: CloneResult, next: CloneResult): Promise<boolean>;
  put(owner: string, key: string, value: CloneResult): Promise<void>;
};
type Bill = (create: () => Promise<string>) => Promise<string>;
const uncertain = 'Grok did not confirm the upload. Refresh saved Grok voices or check Grok Console before trying again.';

// The browser prepares a mono 24 kHz PCM recording with a standard 44-byte WAV header.
function reference(value: string) {
  if (!value.startsWith('data:audio/wav;base64,')) throw new GrokVoiceError(400, 'Choose a WAV voice sample.');
  const wav = Buffer.from(value.slice(value.indexOf(',') + 1), 'base64');
  if (wav.length <= 44 || wav.length > 44 + 120 * 48000 || wav.length % 2 ||
      wav.toString('ascii', 0, 4) !== 'RIFF' || wav.toString('ascii', 8, 16) !== 'WAVEfmt ' ||
      wav.readUInt16LE(20) !== 1 || wav.readUInt16LE(22) !== 1 || wav.readUInt32LE(24) !== 24000 ||
      wav.readUInt16LE(34) !== 16 || wav.toString('ascii', 36, 40) !== 'data' || wav.readUInt32LE(40) !== wav.length - 44) {
    throw new GrokVoiceError(400, 'Use one voice recording up to 120 seconds long.');
  }
  return wav;
}

export class GrokVoiceClones {
  constructor(private store: Store, private request: typeof fetch = fetch) {}

  async create(owner: string, key: string, input: { name: string; reference: string; speakerAuthorized: boolean; retryRejected?: boolean }, bill: Bill) {
    if (input.speakerAuthorized !== true) throw new GrokVoiceError(400, 'Confirm permission to clone this speaker first.');
    const name = typeof input.name === 'string' && input.name.trim();
    if (!name || name.length > 80) throw new GrokVoiceError(400, 'Enter a voice name up to 80 characters.');
    const wav = reference(input.reference);
    const id = createHash('sha256').update(owner).update(wav).digest('hex');
    const slot = 'grok-clone:' + id;
    const op: CloneResult = {id, name, engine: 'grok-tts', assetKind: 'speech', status: 'submitting', message: uncertain};
    const prior = await this.store.get(owner, slot);
    const won = prior
      ? prior.status === 'failed' && input.retryRejected === true && await this.store.replace(owner, slot, prior, op)
      : await this.store.claim(owner, slot, op);
    if (!won) return this.status(owner, key, id);

    let submitted = false;
    try {
      const voiceId = await bill(async () => {
        const data = new FormData();
        data.set('name', name);
        data.set('file', new Blob([new Uint8Array(wav)], {type: 'audio/wav'}), 'voice.wav');
        submitted = true;
        const response = await this.request('https://api.grok.com/v1/custom-voices', {
          method: 'POST', body: data, headers: { Authorization: 'Bearer ' + key },
          signal: AbortSignal.timeout(60000), redirect: 'error',
        });
        if ([400, 401, 403, 404, 413, 415, 422, 429].includes(response.status)) {
          submitted = false;
          throw new GrokVoiceError(response.status, [401,403,404].includes(response.status)
            ? 'Grok denied API cloning for this team. Check Enterprise access or create the voice in Grok Console and refresh.'
            : response.status === 429 ? 'Grok is busy. Please retry later.' : 'Grok rejected this sample. Try a clear single-speaker recording.');
        }
        if (!response.ok) throw new Error();
        const voice = grokVoiceId((await response.json()).voice_id);
        if (!voice) throw new Error();
        await this.store.put(owner, slot, {...op, voiceId: voice, status: 'processing'});
        return voice;
      });
      return this.checked(key, {...op, voiceId});
    } catch (error) {
      const result: CloneResult = {...op, status: submitted ? 'unknown' : 'failed',
        message: submitted ? uncertain : error instanceof Error ? error.message : 'Could not start cloning.'};
      await this.store.replace(owner, slot, op, result);
      return result;
    }
  }

  async status(owner: string, key: string, id: string) {
    const op = /^[a-f0-9]{64}$/.test(id) && await this.store.get(owner, 'grok-clone:' + id);
    if (!op) throw new GrokVoiceError(404, 'This Grok clone request is unavailable.');
    return op.voiceId ? this.checked(key, op) : op;
  }

  private async checked(key: string, op: CloneResult): Promise<CloneResult> {
    try {
      await verifyGrokClone(key, op.voiceId, this.request);
      return {...op, status:'ready', message: undefined};
    } catch {
      return {...op, voiceId: undefined, status:'processing', message:'Could not verify this Grok voice yet. Check status or refresh your saved voices.'};
    }
  }
}
