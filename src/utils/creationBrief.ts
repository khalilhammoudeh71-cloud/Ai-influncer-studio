import type { CreationBrief } from '../types/creation';

type BriefInputs = {
  imagePrompt: string;
  videoPrompt: string;
  avatarScript: string;
  selectedAspectRatio: string;
  requestedRatio: string;
  applied: string;
};

export function applyCreationBrief(previous: BriefInputs, brief?: CreationBrief): BriefInputs {
  if (!brief) return previous;
  const applied = JSON.stringify(brief);
  if (previous.applied === applied) return previous;
  if (brief.kind === 'video') {
    return {...previous, applied, videoPrompt: brief.prompt, requestedRatio: brief.aspectRatio || previous.requestedRatio};
  }
  const selectedAspectRatio = brief.aspectRatio || previous.selectedAspectRatio;
  return brief.kind === 'talking-avatar'
    ? {...previous, applied, selectedAspectRatio, avatarScript: brief.prompt}
    : {...previous, applied, selectedAspectRatio, imagePrompt: brief.prompt};
}
