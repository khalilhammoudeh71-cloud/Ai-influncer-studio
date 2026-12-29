import {studioSpeechRequest,studioTempo,setStudioTempo,type StudioVoice} from '../utils/studioCallSpeech';
import { useEffect, useRef, useState } from 'react';
import { Check, LoaderCircle, Play, Square } from 'lucide-react';
import { getAuthHeaders } from '../services/apiService';
import { validateSpeechStream } from '../utils/streamingSpeech';

const english = "Hey, you’re just in time. I was about to tell you what happened on my walk this morning. Remember that little bakery we found by the water? Well, I finally went inside. The whole place smelled like cinnamon, and there was a piano in the corner. Guess who was playing it? My old music teacher! I hadn’t seen her in ten years, and she still remembered my favorite song.";
const arabic = "أهلين، إجيت بوقتك! كنت رح أحكيلك شو صار معي اليوم الصبح وأنا عم بتمشّى. بتتذكّر هداك المخبز الصغير اللي شفناه جنب البحر؟ اليوم أخيراً دخلت عليه. ريحة القرفة كانت معبّية المكان، وفي بيانو صغير بالزاوية. طيب، احزر مين كانت عم تعزف عليه؟ أستاذة الموسيقى اللي كانت تعلّمني وأنا صغيرة! صار لي عشر سنين ما شفتها، ولسّه بتتذكّر شو أغنيتي المفضّلة.";

type Choice = { value: string; label: string; voiceId?: string };
type Props = {
  choices: Choice[]; value: string; onSelect: (value: string) => void;
  studioPersona?:StudioVoice['persona']; personaId: string; model: string; language: string;
};

async function sampleUrl(voiceId: string, { personaId, model, language, studioPersona }: Props, signal: AbortSignal) {
  const grok = model === 'grok-tts';
  const headers = new Headers(await getAuthHeaders());
  headers.set('Content-Type', 'application/json');
  signal.throwIfAborted();
  const text=language === 'ar' ? arabic : english;
  const response = await fetch('/api/generate-speech', {
    method: 'POST', headers, signal,
    body: JSON.stringify(studioPersona && model==='eleven_v3_conversational'
      ? studioSpeechRequest({persona:studioPersona,voiceModel:model,voiceId},text) : {
      engine: grok ? model : 'elevenlabs', voiceId, speechModel: model,
      text, activePersona: { id: personaId },
      emotion: 'neutral', stream: !grok,
    }),
  });
  if (grok) {
    if (!response.ok) throw new Error();
    const result = await response.json();
    if (result.voiceId !== voiceId || result.model !== model || !result.audioUrl?.startsWith('data:audio/')) throw new Error();
    return result.audioUrl as string;
  }
  validateSpeechStream(response, voiceId, model);
  const blob = await response.blob();
  signal.throwIfAborted();
  if (!blob.size) throw new Error();
  return URL.createObjectURL(blob);
}

export function CallVoiceSamples(props: Props) {
  const { choices, value, onSelect, model, language } = props;
  const [current, setCurrent] = useState<{ value: string; loading: boolean }>();
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  const cache = useRef(new Map<string, string>());

  useEffect(() => {
    const urls = cache.current;
    return () => {
      request.current?.abort();
      for (const url of urls.values()) if (url.startsWith('blob:')) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);

  function stop() {
    request.current?.abort();
    request.current = null;
    setCurrent(undefined);
    setError('');
  }

  async function toggle(choice: Choice) {
    stop();
    const id = choice.voiceId;
    if (!id || current?.value === choice.value) return;
    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    setCurrent({ value: choice.value, loading: true });
    try {
      let url = cache.current.get(id);
      if (!url) {
        url = await sampleUrl(id, props, signal);
        if (signal.aborted) {
          if (url.startsWith('blob:')) URL.revokeObjectURL(url);
          return;
        }
        cache.current.set(id, url);
      }
      const audio = new Audio(url);
      if(props.studioPersona) setStudioTempo(audio,model,studioTempo(props.studioPersona));
      signal.addEventListener('abort', () => audio.pause(), { once: true });
      audio.addEventListener('ended', stop, { signal });
      audio.addEventListener('error', () => {
        stop();
        setError('Could not play ' + choice.label + '. Try another voice.');
      }, { signal });
      await audio.play();
      if (!signal.aborted) setCurrent({ value: choice.value, loading: false });
    } catch {
      if (!signal.aborted) {
        stop();
        setError('Could not preview ' + choice.label + '. Try again or choose another voice.');
      }
    }
  }

  return <fieldset className="min-w-0 space-y-2">
    <legend className="text-sm text-zinc-300">{model === 'grok-tts' ? 'Saved Grok clone' : 'ElevenLabs voice'}</legend>
    <p className="text-xs leading-5 text-zinc-400">Play a 30-second {language === 'ar' ? 'Arabic' : 'English'} sample. New samples may use credits. Tap a name to select it.</p>
    <div className="max-h-64 overflow-y-auto overscroll-contain rounded-xl border border-white/15 divide-y divide-white/10">
      {choices.map(choice => {
        const selected = choice.value === value;
        const active = choice.value === current?.value;
        const loading = active && current?.loading;
        const action = loading ? 'Cancel' : active ? 'Stop' : 'Play';
        return <div key={choice.value} className={'flex items-center ' + (selected ? 'bg-[#E7C477]/10 text-[#E7C477]' : 'text-white')}>
          <button type="button" aria-pressed={selected} onClick={() => { stop(); onSelect(choice.value); }}
            className="flex min-h-12 min-w-0 flex-1 items-center justify-between gap-2 px-3 text-left text-sm hover:bg-white/5 focus-visible:-outline-offset-2">
            <span className="break-words min-w-0">{choice.label}</span>
            {selected && <Check size={16} className="shrink-0" aria-hidden/>}
          </button>
          <button type="button" disabled={!choice.voiceId} onClick={() => void toggle(choice)}
            aria-label={action + ' sample for ' + choice.label} title={choice.voiceId ? action + ' sample' : 'No saved voice'}
            className="grid size-11 shrink-0 place-items-center rounded-full text-[#E7C477] hover:bg-white/10 disabled:opacity-30">
            {loading ? <LoaderCircle className="animate-spin" size={18}/> : active ? <Square size={15} fill="currentColor"/> : <Play size={16} fill="currentColor"/>}
          </button>
        </div>;
      })}
    </div>
    {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
  </fieldset>;
}
