import { CloneAudioInfo } from './AvatarAudioInfo';
import CompanyModelSelect from './CompanyModelSelect';
import { VoiceProviderSelect } from './SpokenModels';
import { VOICE_CLONING_CATALOG, VOICE_CATALOG_NOTES } from '../../shared/voiceCloningCatalog';
import { voiceSamplePolicy, type VoiceCloningModel } from '../../shared/voiceCloningModels';
import { OTHER_VOICE_CHOICES, spokenModelItems } from '../../shared/voiceModelChoices';

const otherItems = OTHER_VOICE_CHOICES.map(model => ({
  ...model, disabled: model.kind === 'unavailable',
  detail: model.availability || (model.kind === 'unavailable' ? 'Not connected in this app'
    : model.kind === 'preset' ? 'Preset voices · not cloning' : 'Singing only'),
}));

export function VoiceModelPicker({ selected, disabled, onSelect }: {
  selected: VoiceCloningModel; disabled: boolean; onSelect: (model: VoiceCloningModel) => void;
}) {
  const select = (id: string) => {
    const model = VOICE_CLONING_CATALOG.find(m => m.id === id);
    if (model && model.id !== selected.id) onSelect(model);
  };
  return <div className="space-y-2">
    <CompanyModelSelect id="voice-model" aria-label="Choose voice model" value={selected.id}
      disabled={disabled} onChange={e => select(e.target.value)} items={[...spokenModelItems(selected.id), ...otherItems]}
      renderMeta={item => {
        const model = VOICE_CLONING_CATALOG.find(m => m.id === item.id)!;
        return model.kind === 'unavailable' || model.kind === 'preset' ? item.detail
          : <><CloneAudioInfo model={model}/>{item.provider} · {item.detail}</>;
      }}/>
    <VoiceProviderSelect engine={selected.id} disabled={disabled} onChange={select}/>
    <p className="text-xs text-slate-400">{voiceSamplePolicy(selected).label}</p>
    <details className="text-xs text-slate-400">
      <summary className="cursor-pointer">Voice model notes</summary>
      {VOICE_CATALOG_NOTES.map(note => <p className="mt-2" key={note}>{note}</p>)}
    </details>
  </div>;
}
