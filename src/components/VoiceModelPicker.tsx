import { CloneAudioInfo } from './AvatarAudioInfo';
import CompanyModelSelect from './CompanyModelSelect';
import {VOICE_CLONING_CATALOG,VOICE_CATALOG_NOTES} from '../../shared/voiceCloningCatalog';
import {voiceSamplePolicy,type VoiceCloningModel} from '../../shared/voiceCloningModels';
export function VoiceModelPicker({selected,disabled,onSelect}:{selected:VoiceCloningModel;disabled:boolean;onSelect:(model:VoiceCloningModel)=>void}){
 return <div className="space-y-2"><CompanyModelSelect id="voice-model" aria-label="Choose voice model" value={selected.id} disabled={disabled} onChange={e=>{const model=VOICE_CLONING_CATALOG.find(m=>m.id===e.target.value);if(model)onSelect(model)}} renderMeta={item=>{
 const model=VOICE_CLONING_CATALOG.find(m=>m.id===item.id)!;
 return model.kind==='unavailable'||model.kind==='preset' ? item.detail : <><CloneAudioInfo model={model}/>{model.provider} · {model.kind==='enrollment'?'Reusable voice ID':model.kind==='reference'?'Reference recording':''}{model.kind==='singing'&&'Singing only'}</>;
}} items={VOICE_CLONING_CATALOG.map(model=>({id:model.id,name:model.name,provider:model.provider,description:model.description,detail:model.availability||(model.kind==='unavailable'?'Not connected in this app':model.kind==='preset'?'Preset voices · not cloning':model.kind==='singing'?'Connected · singing only':'Connected in this app'),disabled:model.kind==='unavailable',documentation:model.documentation}))}/><p className="text-xs text-slate-400">{voiceSamplePolicy(selected).label}</p><details className="text-xs text-slate-400"><summary className="cursor-pointer">Voice model notes</summary>{VOICE_CATALOG_NOTES.map(note=><p className="mt-2" key={note}>{note}</p>)}</details></div>;
}
