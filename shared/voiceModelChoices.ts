import { VOICE_CLONING_CATALOG } from './voiceCloningCatalog';
import { SPOKEN_CLONE_MODELS, voiceCloningModel } from './voiceCloningModels';
import { modelCompany } from './modelCompanies';

// The first route is the default for a new selection. An existing voice always
// retains its own endpoint, sample requirements and enrollment ID.
const sharedModels = [
  { name: 'Zyphra Zonos2', ids: ['wavespeed:zonos2', 'fal:zonos2'] },
  { name: 'OmniVoice', ids: ['wavespeed:omnivoice', 'wiro-voice:k2-fsa/omnivoice'] },
  { name: 'Chatterbox', ids: ['chatterbox', 'fal:chatterbox'] },
  { name: 'Chatterbox Multilingual', ids: ['fal:chatterbox-multilingual', 'wiro-voice:resemble-ai/chatterbox-multilingual'] },
  { name: 'Chatterbox Turbo', ids: ['fal:chatterbox-turbo', 'wiro-voice:resemble-ai/chatterbox-turbo'] },
  { name: 'MiniMax Voice Clone', ids: ['minimax-clone', 'fal:minimax-clone'] },
  { name: 'Hume TADA 3B', ids: ['fal:tada-3b', 'wiro-voice:humeai/tada-3b-ml'] },
  { name: 'Qwen3-TTS Voice Clone', ids: ['wavespeed:qwen3-clone', 'fal:qwen-1.7b', 'fal:qwen-0.6b'] },
];

const routeSizes: Record<string, string> = {
  'wavespeed:qwen3-clone': 'size unspecified',
  'fal:qwen-1.7b': '1.7B',
  'fal:qwen-0.6b': '0.6B',
};

const routes = new Map(SPOKEN_CLONE_MODELS.map(model => [model.id, model]));
export const SPOKEN_MODEL_CHOICES = SPOKEN_CLONE_MODELS.flatMap(model => {
  const family = sharedModels.find(group => group.ids.includes(model.id));
  if (family && family.ids[0] !== model.id) return [];
  const options = (family?.ids ?? [model.id]).map(id => {
    const route = routes.get(id)!;
    const label = routeSizes[id] ? route.provider + ' · ' + routeSizes[id] : route.provider;
    return { model: route, label };
  });
  const name = family?.name ?? model.name;
  // Group by creator independently of the active API or combined route labels.
  const company = model.id === 'fal:index-tts-2' ? 'Bilibili'
    : name.match(/^(OpenMOSS|OpenBMB)\b/)?.[1] ?? modelCompany(model);
  return [{ name, company, options }];
});

export function spokenModelItems(engine: string) {
  const activeId = voiceCloningModel(engine)?.id;
  return SPOKEN_MODEL_CHOICES.map(({ name, company, options }) => {
    const { model } = options.find(option => option.model.id === activeId) ?? options[0];
    return {
      id: model.id, name, company, kind: model.kind, description: model.description,
      provider: options.map(option => option.label).join(' / '),
      detail: model.kind === 'reference' ? 'Reference recording' : 'Reusable voice ID',
    };
  });
}

export function voiceRouteOptions(engine: string) {
  const activeId = voiceCloningModel(engine)?.id;
  return SPOKEN_MODEL_CHOICES.find(choice => choice.options.some(option => option.model.id === activeId))?.options ?? [];
}

// Unconnected listings for models that already have a working route shouldn't
// show up a second time as unavailable in the broader persona catalog.
const redundantListings = new Set([
  'catalog:Venice:tts-chatterbox-hd',
  'catalog:Atlas Cloud:bytedance/seed-audio-1.0',
  'catalog:Runware:alibaba:qwen@3-tts-1.7b-base',
]);
export const OTHER_VOICE_CHOICES = VOICE_CLONING_CATALOG.filter(model =>
  !routes.has(model.id) && !redundantListings.has(model.id)
);
