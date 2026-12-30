import { appShortcut, readAppDraft, type AppDraft, findStudioApp } from '../../shared/agentApps';
import { blocksAgentExecution } from '../../shared/agentPlanIntent';
import { dubTargets, requestedCount } from '../components/AgentBrief';
import { candidates, type Mode, videoEditor } from '../../shared/studioRouting';
import { LIP_SYNC_MAX_BYTES } from './lipSyncUpload';
import { upscaleId } from '../../shared/photoFrame';

type Media = 'image' | 'video' | 'audio' | 'text';
export interface Product {
  files: File[];
  text?: string;
  note?: string;
  libraryId?: string;
}
type Capability = {
  input: Media[];
  output: Media | 'same';
  service?: string;
  permission?: boolean;
  generate?: boolean;
};
function tool(
  input: Media[],
  output: Capability['output'],
  service?: string,
  permission = false
): Capability {
  return { input, output, service, permission };
}
const photo = tool(['image'], 'image');
const editorial = tool(['text'], 'text', 'Studio analysis');
const direction = tool(['image'], 'image', 'Image editor');
export const actions = new Map<string, Capability>([
  ['crop', photo],
  ['skin-enhancer', photo],
  ['beautify', photo],
  ['video-portraits', tool(['video'], 'image')],
  ['frame', tool(['video'], 'image')],
  ['video-skin', tool(['video'], 'video')],
  ['video-retake', tool(['video'], 'video')],
  ['voice-isolate', tool(['audio', 'video'], 'audio', 'ElevenLabs', true)],
  ['lip-sync', tool(['audio', 'video'], 'video', 'Sync Lipsync v3 · fal', true)],
  ['voice-dub', tool(['audio', 'video'], 'audio', 'ElevenLabs', true)],
  ['upscaler', tool(['image'], 'image', 'WaveSpeed')],
  ['bg-remover', tool(['image'], 'image', 'Background removal')],
  ['video-edit', tool(['video'], 'video', 'Video editor')],
  ...[
    'expression',
    'pose',
    'scene',
    'headshot',
    'teleport',
    'repair',
    'retake',
    'hair',
    'ink',
    'morph',
    'muscle',
    'time',
  ].map((id) => [id, direction] as [string, Capability]),
  ...[
    'viral-hooks',
    'brand-deal',
    'ab-tester',
    'platform-adapter',
    'repurpose-studio',
    'comment-intelligence',
  ].map((id) => [id, editorial] as [string, Capability]),
  ...['avatar-profiler', 'dream-collab', 'media-kit'].map(
    (id) => [id, { ...editorial, generate: true }] as [string, Capability]
  ),
  ['library', tool(['image', 'video'], 'same', 'Library')],
]);

export const videoScale = (d: AppDraft) => d.appId === 'upscaler' && /\b(video|clip)\b/i.test(d.prompt);
export const bothVersions = (d: AppDraft) => d.appId === 'library' && /\bboth versions\b/i.test(d.prompt);
const resizeClip = tool(['video'], 'video');
export const capability = (d: AppDraft) => (videoScale(d) ? resizeClip : actions.get(d.appId));
export const workflowTitle = (d: AppDraft) =>
  videoScale(d)
    ? 'Resize video · ' + (/\b4k\b/i.test(d.prompt) ? '4K' : '2K')
    : d.appId === 'library'
      ? bothVersions(d)
        ? 'Save original and final video to Library'
        : 'Save to Library'
      : findStudioApp(d.appId)!.title;
function navigation(text: string) {
  return /^(?:(?:hey|um|uh|yeah|okay|ok|now|next|please|can you|could you|would you|i want (?:you )?to|i need (?:you )?to|let's)[\s,.!]+)*(?:open|launch|go to|show|take me to|bring up|switch to|browse|list)\b/i.test(
    text.trim()
  );
}

// A navigation, hypothetical or planning request must never become a run.
export function workflowRequest(text: string): AppDraft[] | undefined {
  const t = text.trim().replace(/’/g, "'");
  if (
    !t ||
    blocksAgentExecution(t) ||
    /\b(?:don't|do not|never|without|instead of|not yet|how|why|what if|imagine|explain|plan only|pretend|later|only show|should I|would it)\b/i.test(
      t
    )
  )
    return;
  if (navigation(t)) return;
  const clauses = t
    .replace(
      /^(?:take|use) (?:this|my|the attached) (?:video|clip|file|image|photo|audio)[, ]+(?:and )?/i,
      ''
    )
    .split(
      /\s*(?:\b(?:and\s+)?then\b|[.;]\s+(?:next,?\s*)?(?=(?:save|export|dub|resize|crop|upscale|extract|remove|edit|enhance|polish|translate|retouch|adapt|repurpose)\b)|(?:,\s*(?:and\s+)?|\s+and\s+)(?=(?:save|export|dub|resize|crop|upscale|extract|remove|edit|enhance|polish|translate|retouch|adapt|repurpose|generate|open|create|make|post|publish|send|synchroni[sz]e|sync|lip[- ]?sync|schedule)\b))\s*/i
    );
  if (clauses.length > 20) return;
  const steps: AppDraft[] = [];
  for (const raw of clauses) {
    const part = raw.replace(/^[,.\s]+|[,.\s]+$/g, '');
    if (navigation(part)) return;
    const previous = steps.at(-1);
    if (previous?.appId === 'voice-isolate' && /^enhance (?:it|the voice|the audio|my voice)$/i.test(part)) {
      previous.prompt += ' and ' + part;
      continue;
    }
    const format = part.match(/^(?:export|save) (?:it )?(?:as |in )?(wav|mp3|mp4|m4a)$/i);
    if (previous && ['voice-isolate', 'voice-dub'].includes(previous.appId) && format) {
      previous.prompt += ' as ' + format[1];
      continue;
    }
    let draft = appShortcut(part);
    if (/^save both versions (?:in|to) (?:my |the )?library[.!]?$/i.test(part))
      draft = { appId: 'library', prompt: 'Save both versions to Library' };
    else if (/^(?:synchroni[sz]e (?:my |the )?lips|sync (?:my |the )?lips|lip[- ]?sync)\b/i.test(part))
      draft = { appId: 'lip-sync', prompt: part };
    else if (
      /^save (?:it |them |this |that |the (?:result|results|file|photos?|images?|clips?|video) )?(?:in|to) (?:my |the )?library[.!]?$/i.test(
        part
      )
    )
      draft = { appId: 'library', prompt: 'Save to Library' };
    else if (/^extract (?:a |one |the )?(?:still|frame)\b/i.test(part))
      draft = { appId: 'frame', prompt: part };
    else if (
      /^(?:smooth|enhance|retouch) .*skin.*(?:video|clip)|^smooth (?:the )?skin\b/i.test(part) &&
      /\b(?:video|clip)\b/i.test(part)
    )
      draft = { appId: 'video-skin', prompt: part };
    else if (/^(?:edit|restyle) (?:this |my |the )?(?:video|clip)\b/i.test(part))
      draft = { appId: 'video-edit', prompt: part };
    else if (/^retouch (?:it|the photo|this|my)\b/i.test(part)) draft = { appId: 'beautify', prompt: part };
    else if (/^adapt (?:it|that|this)\b/i.test(part)) draft = { appId: 'platform-adapter', prompt: part };
    if (
      !draft ||
      !actions.has(draft.appId) ||
      (draft.appId === 'library' &&
        (!steps.length || !['Save to Library', 'Save both versions to Library'].includes(draft.prompt)))
    )
      return;
    if (steps.at(-1)?.appId === 'library') return;
    if (
      draft.appId === 'upscaler' &&
      previous &&
      capability(previous)?.output === 'video' &&
      !/\b(?:video|clip|photo|image)\b/i.test(part)
    )
      draft.prompt = part + ' (video)';
    steps.push(draft);
  }
  return steps.length ? steps : undefined;
}

export function workflowDescription(steps: AppDraft[]) {
  return steps
    .map((d) => workflowTitle(d) + (d.prompt && d.appId !== 'library' ? ' (' + d.prompt + ')' : ''))
    .join(' → ');
}
// No URL, model, price, action state or consent flag from an LLM response.
export function executableApps(raw: unknown, request: string): AppDraft[] | undefined {
  if (
    !Array.isArray(raw) ||
    !raw.length ||
    raw.length > 20 ||
    navigation(request) ||
    blocksAgentExecution(request)
  )
    return;
  const steps = raw.map(readAppDraft);
  if (!steps.every((s): s is AppDraft => !!s && actions.has(s.appId))) return;
  if (steps[0].appId === 'library' || steps.slice(0, -1).some((s) => s.appId === 'library')) return;
  if (steps.some((s) => s.appId === 'library') && request !== workflowDescription(steps)) {
    const actual = workflowRequest(request);
    if (!actual || JSON.stringify(steps) !== JSON.stringify(actual)) return;
  }
  return steps;
}
export function inputText(d: AppDraft) {
  const t = d.prompt.trim();
  if (d.appId === 'viral-hooks') return t.replace(/^.*?\b(?:hooks|opening lines)\s+(?:about|for|on)\s+/i, '');
  return t;
}
export function workflowProblem(steps: AppDraft[], files: Pick<File, 'type' | 'size'>[], persona: boolean) {
  let media = files.map((f) => f.type.split('/')[0]);
  let text = '';
  for (const [i, d] of steps.entries()) {
    const meta = capability(d);
    if (!meta) return 'Open the app to finish this step.';
    const title = workflowTitle(d);
    if ((meta.service === 'Studio analysis' || d.appId === 'library') && !persona)
      return 'Select a saved persona for ' + title + '.';
    if (meta.input.includes('text')) {
      if (media.length) return 'This step needs text. Remove the media or choose a media tool.';
      if (!meta.generate && !text && !inputText(d)) return 'Add instructions for ' + title + '.';
      if (d.appId === 'ab-tester' && !text && !/\s+(?:vs\.?|versus)\s+|\n/i.test(inputText(d)))
        return 'Separate the two captions with “vs”.';
    } else {
      if (!media.length || media.some((m) => !meta.input.includes(m as Media)))
        return title + ' needs ' + meta.input.join(' or ') + ' input at step ' + (i + 1) + '.';
      if (d.appId === 'lip-sync') {
        if (files.some((f) => f.type.startsWith('video/') && f.size > LIP_SYNC_MAX_BYTES))
          return 'Choose a video up to 50 MB for lip sync.';
        if (
          media.filter((m) => m === 'audio').length !== 1 ||
          (i
            ? media.length !== 1 || files.filter((f) => f.type.startsWith('video/')).length !== 1
            : media.length !== 2 || !media.includes('video'))
        )
          return 'Lip sync needs one original video and one audio track. Use a single dub language.';
        media = ['video'];
      } else if (bothVersions(d)) {
        if (
          files.length !== 1 ||
          !files[0].type.startsWith('video/') ||
          media.length !== 1 ||
          media[0] !== 'video'
        )
          return 'Saving both versions needs one source video and one final video.';
      } else if (d.appId === 'video-retake') {
        if (media.length !== 2 || !range(d.prompt))
          return 'Attach the original and replacement video. Include a range like “from 2 to 5 seconds”.';
        media = ['video'];
      } else if (media.length > 1 && !['library', 'crop', 'skin-enhancer', 'beautify'].includes(d.appId))
        return 'Choose one source for ' + title + '.';
    }
    if (d.appId === 'voice-dub' && !dubTargets(d.prompt).length)
      return 'Include a destination language, such as Spanish.';
    if (d.appId === 'video-portraits' && requestedCount(d.prompt, 'frames', 6) > 30)
      return 'Choose up to 30 distinct portraits.';
    if ((meta.service === 'Image editor' || d.appId === 'video-edit') && !d.prompt.trim())
      return 'Describe the change for ' + title + '.';
    if (meta.output === 'text') {
      text = 'result';
      media = [];
    } else if (meta.output !== 'same') {
      if (d.appId === 'video-portraits') media = Array(requestedCount(d.prompt, 'frames', 6)).fill('image');
      else if (d.appId === 'voice-dub')
        media = dubTargets(d.prompt).map(() => (/\bmp4\b/i.test(d.prompt) ? 'video' : 'audio'));
      else
        media = media.map(() =>
          /\bmp4\b/i.test(d.prompt) && d.appId === 'voice-isolate' ? 'video' : meta.output
        );
    }
  }
}
export function range(t: string) {
  const m = t.match(/\b(\d+(?:\.\d+)?)\s*(?:s|seconds?)?\s*(?:to|[-–])\s*(\d+(?:\.\d+)?)\b/i);
  if (m && Number(m[2]) > Number(m[1])) return [Number(m[1]), Number(m[2])];
}
export function cropDimensions(t: string) {
  if (/\b(?:story|vertical|9:16)\b/i.test(t)) return [1080, 1920];
  if (/\b(?:landscape|horizontal|16:9)\b/i.test(t)) return [1920, 1080];
  if (/\b(?:portrait|4:5)\b/i.test(t)) return [1080, 1350];
  return [1080, 1080];
}

type Model = { id: string; name: string; price?: number; type?: string };
export type Priority = 'studio' | 'economy' | 'fast' | 'premium';
export function selectModel(appId: string, mode: Mode, priority: Priority, models: Model[]) {
  if (appId === 'upscaler') return upscaleId;
  const pref = priority === 'studio' ? mode.quality : priority === 'fast' ? 'balanced' : priority;
  const settings = { ...mode, quality: pref };
  if (appId === 'video-edit') {
    const pool = priority === 'fast' ? models.filter((m) => /turbo|fast|flash|lite/i.test(m.id)) : models;
    return (videoEditor(pool, settings) || videoEditor(models, settings))?.id;
  }
  const ids = candidates(appId, settings, appId !== 'image');
  const available = ids.flatMap((id) => models.filter((m) => m.id === id));
  if (priority === 'fast')
    return (available.find((m) => /flare|flash|fast|turbo|lite/.test(m.id)) || available[0])?.id;
  if (pref === 'economy')
    available.sort(
      (a, b) => (a.price && a.price > 0 ? a.price : Infinity) - (b.price && b.price > 0 ? b.price : Infinity)
    );
  return available[0]?.id;
}
export function repairSuggestion(error: string) {
  if (/quota|storage full|disk space/i.test(error))
    return 'Free some device storage, then resume from this step.';
  if (/timeout|timed out|network|unconfirmed|interrupted/i.test(error))
    return 'Check Generation progress or the provider before starting another paid job. Completed steps are kept.';
  if (/credit|balance|payment|billing|402/i.test(error))
    return 'Check your credits before continuing. No automatic retry will be made.';
  if (/permission|authorized|consent|401|403/i.test(error))
    return 'Check the account and the permission required by this tool.';
  if (/audio|silent|quiet|speaker/i.test(error))
    return 'Check that the source contains an audible voice. Try a clearer recording.';
  if (/skin|face|portrait/i.test(error)) return 'Choose a sharper, well-lit frame with a clear face.';
  if (/photo|image/i.test(error)) return 'Try a clear JPEG or PNG with a visible subject.';
  if (/video|decode|codec|play/i.test(error)) return 'Try an H.264 MP4 with AAC audio.';
  return 'Review the source and instructions. Open the editor to make changes.';
}

export function editingPlan(steps: AppDraft[], models: (string | undefined)[]) {
  const media = steps.at(-1)?.appId === 'library' ? steps.slice(0, -1) : steps;
  if (
    !media.length ||
    media.some(videoScale) ||
    !media.every(
      (s, i) => models[i] && (s.appId === 'upscaler' || actions.get(s.appId)?.service === 'Image editor')
    )
  )
    return;
  return media.map((d, i) => ({
    type: 'edit_image',
    params: {
      modelId: models[i],
      ...(i ? { sourceImageFromStepIndex: i - 1 } : {}),
      ...(d.appId === 'upscaler'
        ? { editType: 'upscaler', targetResolution: /\b2k\b/i.test(d.prompt) ? '2k' : '4k' }
        : {}),
      prompt:
        d.appId === 'upscaler'
          ? 'Increase image resolution. Keep the subject, composition and colors identical.'
          : workflowTitle(d) + '. ' + d.prompt,
    },
  }));
}

export function chooseShot(
  step: { type: string; params: Record<string, unknown> },
  priority: Priority,
  mode: Mode,
  catalog: { models: Model[]; editModels: Model[]; videoModels: Model[] }
) {
  if (step.params.editType === 'upscaler') return upscaleId;
  const edit =
    step.type === 'edit_image' ||
    !!step.params.sourceImage ||
    step.params.sourceImageFromStepIndex !== undefined;
  if (step.type === 'generate_video') {
    const compatible = catalog.videoModels.filter(
      (m) =>
        m.id.startsWith('wavespeed-i2v:') &&
        !/avatar|lip-sync|motion-control|extend|reference-to-video|last-frame|first-last|effect|swap/.test(
          m.id
        ) &&
        /wan|kling|seedance/.test(m.id)
    );
    const rank = (m: Model) =>
      priority === 'fast'
        ? /fast|turbo|lite|flash/.test(m.id)
          ? 0
          : 1
        : priority === 'premium'
          ? /pro|master|premium/.test(m.id)
            ? 0
            : 1
          : 0;
    return compatible.sort((a, b) => rank(a) - rank(b) || (a.price || Infinity) - (b.price || Infinity))[0]
      ?.id;
  }
  return selectModel(edit ? 'retake' : 'image', mode, priority, edit ? catalog.editModels : catalog.models);
}
