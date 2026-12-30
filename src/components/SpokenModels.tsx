import { SPOKEN_CLONE_MODELS } from '../../shared/voiceCloningModels';
import CompanyModelSelect from './CompanyModelSelect';
import { CloneAudioInfo } from './AvatarAudioInfo';

export const spokenModelItems = SPOKEN_CLONE_MODELS.map(model => ({
  ...model, company: model.provider, detail: model.kind === 'reference' ? 'Reference recording' : 'Reusable voice ID',
}));

export function SpokenModelPicker({engine, disabled, onChange}: {
  engine: string; disabled?: boolean; onChange: (engine: string) => void;
}) {
  return <CompanyModelSelect aria-label="Voice cloning model" value={engine} disabled={disabled}
    items={spokenModelItems} className="w-full rounded-xl border border-white/15 bg-white/5 p-3 text-sm"
    onChange={e => onChange(e.target.value)}
    renderMeta={item => <><CloneAudioInfo model={SPOKEN_CLONE_MODELS.find(m=>m.id===item.id)!}/>{item.provider} · {item.detail}</>}/>;
}

export function CloneModelOptions({allowQwen = false}: {allowQwen?: boolean}) {
  return <>
    <optgroup label="Reusable voice">
      {SPOKEN_CLONE_MODELS.filter(m=>m.kind==='enrollment').map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
      {allowQwen && <option value="qwen">Qwen Omni · direct calls</option>}
    </optgroup>
    <optgroup label="Use a reference recording">
      {SPOKEN_CLONE_MODELS.filter(m=>m.kind==='reference').map(m=><option key={m.id} value={m.id}>{m.provider} · {m.name}</option>)}
    </optgroup>
  </>;
}
