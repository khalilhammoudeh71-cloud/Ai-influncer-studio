import { conversationalDelivery, deliveryTraits, type GrokDelivery } from '../../shared/grokDelivery';

type Props = { live?: boolean; value?: GrokDelivery; onChange: (value?: GrokDelivery) => void };

export function GrokDeliveryControls({value, onChange, live}: Props) {
  const speed = value?.speed ?? 1;
  return <details open={live || undefined} className="rounded-xl border border-white/10 bg-black/15 p-3 text-sm">
    <summary className="cursor-pointer font-medium text-[#E7C477]">Advanced voice controls</summary>
    <div className="mt-4 space-y-4">
      <p className="text-xs leading-5 text-zinc-400">These five sliders guide how Grok performs your expression preset. Results can vary between replies. Stability guides tone consistency.</p>
      {deliveryTraits.map(([key, label, low, high]) => {
        const level = value?.[key];
        return <label key={key} className="block">
          <span className="flex justify-between">{label}<span className="tabular-nums text-[#E7C477]">{level === undefined ? 'Preset' : level + '%'}</span></span>
          <input type="range" aria-label={label} min={0} max={100} step={5} value={level ?? 50}
            aria-valuetext={level === undefined ? 'Preset' : level + '%'}
            className="block h-7 w-full accent-[#E7C477]"
            onChange={event => onChange({...value, [key]: event.target.valueAsNumber})}/>
          <span className="flex justify-between text-xs text-zinc-400">{low}<span>{high}</span></span>
        </label>;
      })}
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
