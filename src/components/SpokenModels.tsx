import { spokenModelItems, voiceRouteOptions } from '../../shared/voiceModelChoices';
import { voiceCloningModel } from '../../shared/voiceCloningModels';
import CompanyModelSelect from './CompanyModelSelect';
import { CloneAudioInfo } from './AvatarAudioInfo';

type PickerProps = { engine: string; disabled?: boolean; onChange: (engine: string) => void };
const selectClass = 'mt-1 block min-h-11 w-full min-w-0 rounded-lg border border-white/15 bg-zinc-800 px-2 text-base text-white sm:text-sm';

export function VoiceProviderSelect({ engine, disabled, onChange }: PickerProps) {
  const options = voiceRouteOptions(engine);
  if (options.length < 2) return null;
  return <label className="mt-2 block text-sm">Voice API provider
    <select className={selectClass} value={voiceCloningModel(engine)?.id} disabled={disabled}
      onChange={event => onChange(event.target.value)}>
      {options.map(({model, label}) => <option key={model.id} value={model.id}>{label}</option>)}
    </select>
  </label>;
}

export function SpokenModelPicker(props: PickerProps) {
  const { engine, disabled, onChange } = props;
  const current = voiceCloningModel(engine)?.id ?? engine;
  return <>
    <CompanyModelSelect aria-label="Voice cloning model" value={current} disabled={disabled}
      items={spokenModelItems(current)} className="w-full rounded-xl border border-white/15 bg-white/5 p-3 text-sm"
      onChange={e => { if (current !== e.target.value) onChange(e.target.value); }}
      renderMeta={item => <><CloneAudioInfo model={voiceCloningModel(item.id)!}/>{item.provider} · {item.detail}</>}/>
    <VoiceProviderSelect {...props}/>
  </>;
}

export function CloneModelSelect({allowQwen, allowKeep, ...props}: PickerProps & {allowQwen?: boolean; allowKeep?: boolean}) {
  const { engine, disabled, onChange } = props;
  const items = spokenModelItems(engine);
  const options = (kind: 'enrollment' | 'reference') => items
    .filter(item => item.kind === kind)
    .map(item => <option key={item.id} value={item.id}>{item.name}</option>);
  return <>
    <label className="block text-sm">Cloning model
      <select value={voiceCloningModel(engine)?.id ?? engine} disabled={disabled}
        onChange={event => onChange(event.target.value)} className={selectClass}>
        <optgroup label="Reusable voice">
          {options('enrollment')}
          {allowQwen && <option value="qwen">Qwen Omni · direct calls</option>}
        </optgroup>
        <optgroup label="Use a reference recording">{options('reference')}</optgroup>
        {allowKeep && <option value="none">Keep current voice</option>}
      </select>
    </label>
    <VoiceProviderSelect {...props}/>
  </>;
}
