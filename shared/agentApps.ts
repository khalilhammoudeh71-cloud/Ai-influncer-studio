import { shelves, soundApps, soundShortcuts } from './studioCatalog';
import { blocksAgentExecution } from './agentPlanIntent';
import type { NavEntry } from '../src/types';

export type AppDraft = { appId: string; prompt: string };
export type StudioApp = { id: string; title: string; summary: string; category: string; entry: NavEntry };
const workspace = (
  id: string,
  title: string,
  summary: string,
  entry: NavEntry,
  category = 'Workspace'
): StudioApp => ({ id, title, summary, entry, category });

const screens = [
  workspace('personas', 'Personas', 'Choose, manage or duplicate a persona.', { view: 'personas' }),
  workspace('new-persona', 'Create a persona', 'Build an identity from photos, video or a description.', {
    view: 'create-persona',
  }),
  workspace('edit-persona', 'Edit persona', 'Update the selected persona, references and voice.', {
    view: 'create-persona',
    params: { editCurrent: true },
  }),
  workspace('chat', 'Persona chat', 'Text or call the selected persona.', { view: 'assistant' }),
  workspace('create', 'Create content', 'Choose a format to start creating.', { view: 'create' }),
  workspace(
    'image',
    'Image Studio',
    'Generate images with a prompt and references.',
    { view: 'create', subView: 'image' },
    'Create'
  ),
  workspace(
    'video',
    'Video Studio',
    'Create a video from text or images.',
    { view: 'create', subView: 'video' },
    'Create'
  ),
  workspace(
    'avatar',
    'Talking Avatar Studio',
    'Animate a speaking portrait with a script or recording.',
    { view: 'create', subView: 'talking-avatar' },
    'Create'
  ),
  workspace('channels', 'Channels', 'Manage channels, automate episodes and set up publishing.', {
    view: 'channels',
  }),
  workspace('library', 'Library', 'Find, download and reuse saved creations.', { view: 'gallery' }),
  workspace('planner', 'Content planner', 'Manage your calendar and schedule posts.', { view: 'planner' }),
  workspace('trends', 'Trends', 'Explore social trends and find ideas.', { view: 'trends' }),
  workspace('revenue', 'Revenue', 'Review your earnings and add income.', { view: 'revenue' }),
  workspace('jobs', 'Generation progress', 'Check jobs, retry failures and save completed work.', {
    view: 'gallery',
    params: { jobCenter: true },
  }),
  workspace('models', 'Model settings', 'Choose simple or advanced controls and review model updates.', {
    view: 'settings',
    params: { section: 'models' },
  }),
  workspace('integrations', 'Integrations', 'Manage connected services.', {
    view: 'settings',
    params: { section: 'integrations' },
  }),
  workspace('appearance', 'Appearance', 'Change the workspace theme.', {
    view: 'settings',
    params: { section: 'appearance' },
  }),
  workspace('account', 'Account settings', 'Manage your account.', {
    view: 'settings',
    params: { section: 'account' },
  }),
  workspace('settings', 'Settings', 'Account, connections and appearance.', { view: 'settings' }),
  workspace('billing', 'Billing', 'Review credits, usage and plan options.', {
    view: 'settings',
    params: { billing: true },
  }),
  ...(['image', 'video', 'audio'] as const).map((toolMedia, i) =>
    workspace(
      toolMedia + '-apps',
      ['Image apps', 'Video apps', 'Sound apps'][i],
      'Browse the full directory.',
      { view: 'intelligence', params: { toolMedia } }
    )
  ),
];

export const studioApps: StudioApp[] = [
  ...screens,
  ...shelves.flatMap((s) =>
    s.cards.map(([id, title, summary]) =>
      workspace(
        id,
        id === 'voice' ? 'Voice Studio for video' : title,
        summary,
        { view: 'intelligence', params: { initialTool: id } },
        s.category
      )
    )
  ),
  ...soundApps.map(({ id, title, summary, destination }) =>
    workspace(
      id,
      title,
      summary,
      { view: 'create', subView: 'voice', params: { voiceTool: destination } },
      'Sound'
    )
  ),
];
const byId = new Map(studioApps.map((app) => [app.id, app]));
for (const { id, parent, destination } of soundShortcuts) {
  const app = byId.get(parent)!;
  byId.set(id, { ...app, id, entry: { ...app.entry, params: { voiceTool: destination } } });
}
export const findStudioApp = (id: string) => byId.get(id);

// The planner can propose an editor and plain text. Navigation, permissions,
// files, model IDs, network endpoints and submit actions come only from Studio.
export function readAppDraft(raw: unknown): AppDraft | undefined {
  if (!raw || typeof raw !== 'object') return;
  const { appId, prompt } = raw as Record<string, unknown>;
  if (typeof appId !== 'string' || !byId.has(appId)) return;
  return { appId, prompt: typeof prompt === 'string' ? prompt.trim().slice(0, 12000) : '' };
}

const phrases: Record<string, string[]> = {
  'voice-dub': ['dub', 'dub my video', 'translate audio', 'translate video', 'translate speech', 'dub this'],
  'voice-isolate': [
    'voice isolator',
    'isolate voice',
    'isolate vocals',
    'clean up audio',
    'clean audio',
    'enhance voice',
    'remove noise',
    'remove background noise',
    'remove music',
    'noise reduction',
    'remove background voices',
  ],
  'voice-song': [
    'improve my singing',
    'enhance singing',
    'add instrumentals',
    'polish vocals',
    'backing track',
  ],
  'voice-library': ['community voices', 'browse voices'],
  'voice-changer': ['voice changer', 'change voice', 'change a voice', 'voice changer and remix'],
  'voice-studio': ['voiceover', 'text to speech', 'tts studio'],
  'voice-clone': ['voice cloning', 'voice clone', 'clone my voice', 'instant voice clone'],
  'voice-design': ['design a voice'],
  'video-portraits': [
    'extract frames',
    'capture frames',
    '2k portraits',
    'video to portraits',
    'extract portraits',
    'video to photos',
  ],
  'call-reel': [
    'call into a reel',
    'call to a reel',
    'recording into a reel',
    'call highlight',
    'call to reel',
  ],
  conversation: [
    'multi person conversation',
    'multiple speakers',
    'conversation between',
    'persona conversation',
    'two person conversation',
    'two personas talking',
  ],
  'bg-remover': ['remove background', 'background remover', 'transparent background', 'cut out background'],
  'video-skin': ['enhance video skin', 'smooth skin in video'],
  'skin-enhancer': ['enhance skin', 'smooth skin'],
  upscaler: ['upscale', 'image upscaler', 'upscale images'],
  beautify: ['beautify', 'retouch portrait'],
  canvas: ['outpaint', 'extend photo'],
  'virtual-tryon': ['virtual try on', 'try on clothes'],
  'video-edit': ['video editor', 'edit video'],
  'video-repair': ['repair video', 'fix video'],
  crop: ['crop', 'resize image', 'resize photo'],
  talk: ['talking photo'],
  join: ['video stitcher', 'join videos', 'stitch clips'],
  'lip-sync': ['lip sync', 'lipsync'],
  frame: ['extract frame', 'save frame'],
  'carousel-creator': ['make a carousel', 'create a carousel', 'instagram carousel'],
  'viral-hooks': ['viral hooks', 'hook generator', 'video hooks'],
  'ab-tester': ['a b test', 'test captions'],
  'brand-deal': ['brand deal', 'analyze offer'],
  'repurpose-studio': ['repurpose', 'turn transcript into posts'],
  'platform-adapter': ['adapt content', 'cross platform adapter'],
  'comment-intelligence': ['analyze comments', 'comment intelligence', 'reply to comments'],
  'avatar-profiler': ['analyze audience', 'audience profile'],
  'group-photoshoot': ['group photoshoot'],
  '3d-studio': ['3d studio'],
  'image-apps': ['image tools'],
  'audio-apps': ['audio apps', 'sound tools', 'voice tools'],
  'video-apps': ['video tools'],
  channels: ['channel mode', 'create a channel', 'manage channels'],
  jobs: ['jobs', 'my jobs', 'job center', 'check jobs', 'generation queue', 'job status'],
  models: ['model updates', 'model notifications', 'advanced controls', 'default models'],
  appearance: ['theme', 'change theme'],
  integrations: ['connections', 'connected services'],
  planner: ['schedule a post', 'schedule posts', 'calendar', 'planner'],
  library: ['gallery', 'my creations', 'media library'],
  chat: ['persona call', 'chat with my persona', 'voice call'],
  billing: ['my credits', 'manage subscription', 'check my balance'],
  avatar: ['talking avatar'],
  'new-persona': ['persona builder'],
  'edit-persona': ['edit my persona'],
};
const clean = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const index = studioApps.map((app) => {
  const modes = soundShortcuts.filter(s => s.parent === app.id).flatMap(s => [...s.names]);
  const names = [app.title, ...(phrases[app.id] || []), ...modes].map(clean);
  return { app, names, words: clean([app.id, ...names, app.summary, app.category].join(' ')).split(' ') };
});

export function searchApps(query: string) {
  const phrase = clean(query);
  if (!phrase) return studioApps;
  const tokens = phrase
    .split(' ')
    .filter(
      (w) =>
        w.length > 1 &&
        !/^(?:of|the|this|an|want|into|to|in|my|on|that|hi|please|can|you|and|for|from|me|about|with|it|do|could|us|our|how)$/.test(
          w
        )
    );
  return index
    .map(({ app, names, words }) => {
      const score = names.includes(phrase)
        ? 1000
        : names.some((name) => name.includes(phrase))
          ? 500
          : tokens.reduce(
              (n, token) =>
                n + (words.includes(token) ? 4 : words.some((word) => word.startsWith(token)) ? 1 : 0),
              0
            );
      return { app, score };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ app }) => app);
}

// Local shortcuts only prepare drafts. Ambiguous, hypothetical, research and
// multi-action requests stay with the conversational planner.
export function appShortcut(text: string): AppDraft | undefined {
  const original = text.trim().replace(/’/g, "'");
  if (
    !original ||
    blocksAgentExecution(original) ||
    /\b(?:don't|do not|never|instead of|imagine|pretend|explain|why|how|what|compare the|without|then|after that|research|brainstorm)\b/i.test(
      original
    )
  )
    return;
  const request = original.replace(
    /^(?:(?:hey|um|uh|yeah|okay|ok|now|next|please|can you|could you|would you|i want (?:you )?to|i need (?:you )?to|let's)[\s,.!]+)+/i,
    ''
  );
  const open = /^(?:open|launch|go to|bring up|use|show me|start|switch to|take me to)\s+/i.test(request);
  const arg = request.replace(
    /^(?:open|launch|go to|bring up|use|show me|start|switch to|take me to)\s+(?:the )?/i,
    ''
  );
  const short = clean(arg.replace(/\b(?:this|the|my|attached|your|our|please)\b/gi, ' '));
  const match = index
    .flatMap(({ app, names }) => names.map((name) => ({ app, name })))
    .filter(
      ({ app, name }) =>
        short === name ||
        clean(arg) === name ||
        ((open || (app.category !== 'Workspace' && app.category !== 'Create')) &&
          (short.startsWith(name + ' ') || clean(arg).startsWith(name + ' ')) &&
          (name.includes(' ') ||
            ['dub', 'upscale', 'crop', 'dubbing', 'repurpose', 'lipsync'].includes(name)))
    )
    .sort((a, b) => b.name.length - a.name.length)[0];
  const mode = soundShortcuts.find(
    (s) => s.parent === match?.app.id && s.names.some((name) => clean(name) === match.name)
  );
  let appId = mode?.id ?? match?.app.id;
  if (
    /^(?:remove|clean|clean up|reduce|filter out|isolate|enhance|fix|denoise)\b.*\b(?:noises?|noise|audio|vocals?|voices?|speaker|hiss|hum)\b/i.test(
      arg
    )
  )
    appId = 'voice-isolate';
  else if (/^(?:turn|make|convert|edit)\b.*\b(?:call|recording)\b.*\breel\b/i.test(arg)) appId = 'call-reel';
  else if (/^(?:extract|capture|grab|save|pick|find)\b.*\b(?:frames|portraits|angles|stills)\b/i.test(arg))
    appId = 'video-portraits';
  else if (/^(?:translate|dub)\b.*\b(?:clip|video|recording|audio|speech)\b/i.test(arg)) appId = 'voice-dub';
  else if (
    /^(?:create|write|direct|make|start)\b.*\b(?:conversation|dialogue|dialog)\b.*\b(?:personas?|between|speakers?)\b/i.test(
      arg
    )
  )
    appId = 'conversation';
  else if (/^clone\b.*\bgrok\b/i.test(arg)) appId = 'voice-grok';
  else if (/^remove\b.*\bbackground\b/i.test(arg) && !/\bvideo\b/i.test(arg)) appId = 'bg-remover';
  else if (/^(?:create|write|draft|give me|generate)\b.*\b(?:viral hooks|opening lines)\b/i.test(arg))
    appId = 'viral-hooks';
  if (!appId) return;
  if (
    /\b(?:and|then)\s+(?:also\s+)?(?:make|generate|create|publish|schedule|send|run|open|dub|use|edit|remove|turn|post)\b/i.test(
      request
    )
  )
    return;
  if (
    !open &&
    ['new-persona', 'voice-clone', '3d-studio', 'join'].includes(appId) &&
    clean(arg) !== clean(byId.get(appId)!.title)
  )
    return;
  const prompt = arg.split(/:\s+(.+)/s)[1] ?? arg;
  return { appId, prompt: clean(prompt) === clean(byId.get(appId)!.title) ? '' : prompt };
}

// Only explicit references can carry a just-exported file into another editor.
// Ignore references in the script or brief after a colon.
export function refersToExport(request: string) {
  return /\b(?:it|that|this|the (?:last|previous|exported) (?:image|photo|frame|video|reel|clip|recording|file|export|result))\b/i.test(
    request.split(':', 1)[0]
  );
}

export function appPlanningHint(request: string) {
  if (blocksAgentExecution(request) || clean(request).length < 3) return '';
  const candidates = searchApps(request.slice(0, 2000)).slice(0, 8);
  if (!candidates.length) return '';
  return (
    'Studio editors available for this request (ID = name): ' +
    candidates.map((app) => app.id + ' = ' + app.title).join(', ') +
    '. For a requested interactive task that needs one of these editors, propose type studio_app with params {appId, prompt} using the exact ID and a self-contained editable brief. Use only studio_app steps in that response. Prefer the existing production steps when they support the request. No steps for discussion or advice. The user reviews and runs each app inside Super Agent. Never claim it ran or opened.'
  );
}
