import { conversationalDelivery, replyStyles, type GrokDelivery } from '../../shared/grokDelivery';

type Props = { live?: boolean; value?: GrokDelivery; onChange: (value?: GrokDelivery) => void };

export function GrokDeliveryControls({value, onChange, live}: Props) {
  const speed = value?.speed ?? 1;
  return <details open={live || undefined} className="rounded-xl border border-white/10 bg-black/15 p-3 text-sm">
    <summary className="cursor-pointer font-medium text-[#E7C477]">Advanced voice controls</summary>
    <div className="mt-4 space-y-4">
      <label className="block">Voice tone · audio EQ
        <input type="range" aria-label="Voice tone" min={-10} max={10} step={1} value={value?.tone ?? 0}
          className="block h-8 w-full accent-[#E7C477]" onChange={event=>onChange({...value,tone:event.target.valueAsNumber})}/>
        <span className="flex justify-between text-xs text-zinc-400"><span>Darker</span><span>Original</span><span>Brighter</span></span>
      </label>
      <p className="text-xs text-zinc-400">Adjusts bass and treble {live ? 'as you listen' : 'during playback'}. The cloned voice stays the same.</p>
      <label className="block">Reply style
        <select aria-label="Reply style" value={value?.style ?? ''}
          className="mt-2 w-full rounded-xl border border-white/15 bg-zinc-800 p-3 text-white"
          onChange={event=>onChange({...value,style:event.target.value as keyof typeof replyStyles || undefined})}>
          <option value="">Persona default</option>
          <option value="candid">Candid · plain and direct</option>
          <option value="lively">Lively · animated and playful</option>
          <option value="calm">Calm · understated</option>
          <option value="warm">Warm · gentle and friendly</option>
        </select>
      </label>
      <p className="text-xs leading-5 text-zinc-400">Guides Grok’s wording. Vocal expression varies. Grok’s content rules still apply.</p>
      <div className="space-y-3 border-t border-white/10 pt-4">
        <label className="block">
          <span className="flex justify-between">Speaking speed<span className="tabular-nums text-[#E7C477]">{speed.toFixed(2)}×</span></span>
          <input type="range" aria-label="Speaking speed" min={0.7} max={1.5} step={0.05} value={speed}
            className="block h-7 w-full accent-[#E7C477]" onChange={event => onChange({...value, speed:event.target.valueAsNumber})}/>
        </label>
        <label className="block">Reasoning
          <select aria-label="Reasoning" value={value?.reasoning ?? 'high'}
            className="mt-2 w-full rounded-xl border border-white/15 bg-zinc-800 p-3 text-white"
            onChange={event => onChange({...value, reasoning:event.target.value === 'none' ? 'none' : 'high'})}>
            <option value="high">High · nuanced replies</option>
            <option value="none">Off · skip extra reasoning</option>
          </select>
        </label>
        <p className="text-xs text-zinc-400">{live ? 'Speed and reasoning apply to upcoming replies.' : 'Grok applies speed and reasoning directly on your next call.'}</p>
      </div>
      <div className="flex flex-wrap justify-between gap-2">
        <button type="button" className="min-h-11 rounded-xl bg-[#E7C477]/10 px-3 font-medium text-[#E7C477]" onClick={()=>onChange(conversationalDelivery)}>Use conversational settings</button>
        <button type="button" className="min-h-11 px-2 text-zinc-300 underline" onClick={()=>onChange(undefined)}>Reset to defaults</button>
      </div>
    </div>
  </details>;
}
