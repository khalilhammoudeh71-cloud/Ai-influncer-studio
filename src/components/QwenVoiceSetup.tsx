import { useRef, useState } from 'react';
import { QWEN_VOICE_MODEL, QWEN_VOICE_REGION, QWEN_WAV_MAX_BYTES, qwenVoiceStorageKey, type QwenVoiceBinding } from '../../shared/qwenVoice';
import { getAuthHeaders } from '../services/apiService';
import { accountLocalStorage, getActiveStorageUserId } from '../utils/accountStorage';

export function readQwenVoice(personaId?: string): QwenVoiceBinding | null {
  try {
    const binding = JSON.parse(accountLocalStorage.getItem(qwenVoiceStorageKey(personaId)) || 'null');
    return binding?.voice && binding?.proof && binding.model === QWEN_VOICE_MODEL && binding.region === QWEN_VOICE_REGION ? binding : null;
  } catch { return null; }
}

export function QwenVoiceSetup(props: { personaId: string; onSave?(voice: QwenVoiceBinding): void }) {
  const { personaId } = props;
  const [saved, setSaved] = useState<QwenVoiceBinding | null>(() => readQwenVoice(personaId));
  const [pending, setPending] = useState<QwenVoiceBinding | null>(null);
  const [name, setName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const enrolling = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);

  function save(binding: QwenVoiceBinding) {
    const key = qwenVoiceStorageKey(personaId);
    const value = JSON.stringify(binding);
    accountLocalStorage.setItem(key, value);
    if (accountLocalStorage.getItem(key) !== value) throw new Error('The clone was created, but saving on this device failed. Retry saving the voice.');
    setPending(null);
    setSaved(binding);
    setStatus(`Saved ${binding.name} on this device for Qwen calls.`);
    props.onSave?.(binding);
  }

  async function enroll() {
    if (enrolling.current || pending || !file || !consent) return;
    if (!/^[A-Za-z0-9_]{1,16}$/.test(name.trim())) { setStatus('Use 1–16 letters, numbers, or underscores for the voice name.'); return; }
    if (file.size > QWEN_WAV_MAX_BYTES || !file.name.toLowerCase().endsWith('.wav')) {
      setStatus('Choose a WAV file under 3 MiB.');
      return;
    }
    const owner = getActiveStorageUserId();
    enrolling.current = true;
    setBusy(true);
    setStatus(`Enrolling with Alibaba Cloud Model Studio…`);
    try {
      const audio = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).replace(/^data:[^;]+;/, 'data:audio/wav;'));
        reader.onerror = () => reject(new Error('Could not read the recording.'));
        reader.readAsDataURL(file);
      });
      const authHeaders = await getAuthHeaders();
      if (getActiveStorageUserId() !== owner) return;
      const response = await fetch(`/api/native-voice/qwen/enroll`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({ personaId, name, audio, speakerConsent: consent }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not confirm enrollment. Check the provider console before retrying.');
      if (getActiveStorageUserId() !== owner) return;
      setPending(data);
      setFile(null);
      setConsent(false);
      if (fileInput.current) fileInput.current.value = '';
      save(data);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not confirm enrollment. Check the provider console before retrying.');
    } finally { enrolling.current = false; setBusy(false); }
  }


  return <details className="rounded-xl border border-white/15 p-3 text-sm text-zinc-300" open={!saved}>
    <summary className="cursor-pointer">{saved ? `Saved Qwen voice: ${saved.name}` : 'Enroll a Qwen voice'}</summary>
    <div className="mt-3 space-y-3">
      <p>Alibaba Cloud processes this recording in Singapore. Enrollment and calls may incur provider charges.</p>
      <label className="block">Qwen voice name<input value={name} maxLength={16} onChange={e => setName(e.target.value)} disabled={busy} className="mt-1 block w-full rounded-lg border border-white/20 bg-zinc-800 p-2 text-white" /></label>
      <label className="block">Authorized recording<input ref={fileInput} type="file" accept=".wav,audio/wav" onChange={e => { setFile(e.target.files?.[0] || null); setConsent(false); }} disabled={busy} className="mt-1 block w-full" /></label>
      <p className="text-xs">Use a 3–60 second mono 24 kHz, 16-bit PCM WAV under 3 MiB. Aim for 10–20 seconds of clear speech.</p>
      <label className="flex items-start gap-2"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} disabled={busy} />I am the speaker or have the speaker’s permission to send this recording to Alibaba Cloud and clone and use their voice.</label>
      {pending ? <button type="button" onClick={() => { try { save(pending); } catch { setStatus('Could not save the enrolled voice on this device.'); } }} className="min-h-11 text-[#E7C477] underline">Retry saving Qwen voice</button>
        : <button type="button" onClick={() => void enroll()} disabled={busy || !file || !consent || !name.trim()} className="min-h-11 rounded-lg border border-[#E7C477]/40 px-3 text-[#E7C477] disabled:opacity-50">Enroll Qwen voice</button>}
      {status && <p role="status">{status}</p>}
    </div>
  </details>;
}
