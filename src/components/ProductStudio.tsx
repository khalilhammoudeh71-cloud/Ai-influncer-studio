import {productPhoto} from './photoDirections';
import {PhotoInput,RenderSet} from './CreativeLab';
import {directions} from './creativeMedia';
import type {Persona} from '../types';
import { useState } from 'react';
import type { NavActions } from '../types';
import type { CreationBrief } from '../types/creation';

const modes = [
  ['image', 'Product Photo', 'Add a product reference in Image Studio before generating.'],
  ['video', 'Product Video', 'Use a product photo as the opening frame in Video Studio.'],
  ['talking-avatar', 'UGC Advertisement', 'Choose a presenter or upload a portrait holding the product in Talking Avatar. Review the script and voice before generating.'],
] as const;

export default function ProductStudio({ nav,persona }: { nav: NavActions,persona:Persona }) {
  const [ref,pick]=useState('');
  const [mode, choose] = useState<typeof modes[number]>(modes[0]);
  const [name, setName] = useState('');
  const [details, setDetails] = useState({ image: '', video: '', 'talking-avatar': '' });
  const [cta, setCta] = useState('');
  const [kind, title, description] = mode;
  const [withPresenter,setWithPresenter] = useState(false);
  const solo = kind === 'image' && !withPresenter;
  const ad = kind === 'talking-avatar';
  const product = name.trim();
  const detail = details[kind].trim();
  const prompt = ad
    ? [`Meet ${product}.`, detail, cta.trim()].filter(Boolean).join(' ')
    : kind === 'image' ? productPhoto(product,detail,withPresenter)
    : [
        `Film a slow push toward ${product}, starting with the supplied product shot. Keep the label in focus as the light moves across the surface.`,
        'Match the reference packaging, proportions, colors and lettering. Do not add extra text.',
        detail,
      ].filter(Boolean).join(' ');

  return <form className="mx-auto max-w-2xl space-y-5" onSubmit={event => {
    event.preventDefault();
    if (!product || (ad && !detail)) return;
    const brief: CreationBrief = { kind, title, description, prompt };
    // Navigation history is serialized to device-wide storage. Keep campaign copy in memory.
    nav.push({ view: 'create', subView: kind, params: Object.defineProperty({}, 'brief', { value: brief }) });
  }}>
    <h1 className="text-2xl font-semibold">Product Studio</h1>
    <div role="group" aria-label="Format" className="flex flex-wrap gap-2">
      {modes.map(item => <button type="button" key={item[0]} aria-pressed={item === mode}
        className={`rounded-xl border px-4 py-3 text-sm ${item === mode ? 'border-[var(--accent-primary)] text-[var(--accent-primary)] bg-[var(--accent-muted)]' : 'border-[var(--border-default)]'}`}
        onClick={() => choose(item)}>{item[1]}</button>)}
    </div>
    <label className="grid gap-2">Product name
      <input required maxLength={100} className="rounded-xl bg-[var(--bg-input)] p-3" value={name} onChange={e => setName(e.target.value)} placeholder="Brand and product" />
    </label>
    <label className="grid gap-2">{ad ? 'Spoken product description' : 'Scene or feature to highlight (optional)'}
      <textarea required={ad} maxLength={700} className="rounded-xl bg-[var(--bg-input)] p-3" value={details[kind]} onChange={e => setDetails({ ...details, [kind]: e.target.value })} />
    </label>
    {ad && <label className="grid gap-2">Call to action (optional)
      <input maxLength={160} className="rounded-xl bg-[var(--bg-input)] p-3" value={cta} onChange={e => setCta(e.target.value)} />
    </label>}
    {kind==='image' && <label className="flex items-center gap-2">
      <input type="checkbox" checked={withPresenter} onChange={e=>setWithPresenter(e.target.checked)} />
      Show {persona.name} holding the product
    </label>}
    <PhotoInput label="Product photo"  onPick={p=>pick(p[0])}/>
    {ref&&<><img className="h-32 rounded-xl" src={ref} alt="Product"/>
      {ad&&<p>Keep the spoken line under 12 words for a five-second ad. For longer scripts use Talking Avatar below.</p>}
      <RenderSet tool="product-studio" persona={persona} disabled={!product||(ad&&(!detail||prompt.split(/\s+/).length>12))} source={solo?ref:undefined} reference={solo?undefined:ref} prompts={[kind==='image'?prompt:directions.product+' '+product+'. Vertical lifestyle portrait. '+(ad?'Presenter looks at camera.':detail)]} clip={ad?'Creator speaks to camera with synchronized voice, saying exactly "'+prompt+'". Keep product visible.':kind==='video'?prompt:undefined} label={'Generate '+title}/>
    </>}
    <p className="text-sm text-[var(--text-secondary)]">For manual control, open the full studio. {description}</p>
    <button disabled={!product || (ad && !detail)} className="btn-gold-primary px-5 py-3 disabled:opacity-50">Review {ad ? 'script' : 'prompt'} in {ad ? 'Talking Avatar' : kind === 'video' ? 'Video Studio' : 'Image Studio'}</button>
  </form>;
}
