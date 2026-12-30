import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  studioApps,
  findStudioApp,
  searchApps,
  readAppDraft,
  appShortcut,
  appPlanningHint,
  refersToExport,
} from './agentApps';
import { shelvesForMedia } from '../src/components/toolCatalog';
import { soundTools } from '../src/components/soundTools';
import { decodeAgentReply, validateSuperAgentPlanSteps } from '../server/superAgent';
import { normalizeAgentSteps } from '../src/utils/agentStepValidation';
import { originalFile, requestedCount, dubTargets, voiceFormat } from '../src/components/AgentBrief';

test('all three directories and Studio screens have unique, reachable destinations', () => {
  assert.equal(new Set(studioApps.map((app) => app.id)).size, studioApps.length);
  for (const media of ['image', 'video', 'audio'] as const) {
    for (const shelf of shelvesForMedia(media))
      for (const [id] of shelf.cards) {
        const app = findStudioApp(id);
        assert.ok(app, id);
        if (media === 'audio')
          assert.equal(app.entry.params.voiceTool, soundTools.find((tool) => tool.id === id)?.destination);
        else assert.equal(app.entry.params.initialTool, id);
      }
  }
  for (const app of studioApps) {
    assert.notEqual(app.entry.view, 'agent');
    assert.equal(appShortcut('Open ' + app.title)?.appId, app.id, app.title);
    assert.equal(searchApps(app.title)[0]?.id, app.id, app.title);
  }
  for (const id of [
    'personas',
    'new-persona',
    'edit-persona',
    'chat',
    'library',
    'channels',
    'billing',
    'planner',
    'trends',
    'revenue',
    'settings',
    'avatar',
    'video',
    'image',
    'jobs',
  ])
    assert.ok(findStudioApp(id), id);
});

test('natural requests prepare the same app for voice and text', () => {
  for (const [text, id] of Object.entries({
    'Can you dub this video into French and Spanish?': 'voice-dub',
    'Please clean up the background noise on my recording': 'voice-isolate',
    'Remove the background from this photo': 'bg-remover',
    'Turn my last phone call into a reel': 'call-reel',
    'Extract 7 frames from my video': 'video-portraits',
    'Now upscale it to 2K': 'upscaler',
    'Next, dub that into Spanish': 'voice-dub',
    'Generate 8 viral hooks about solo travel': 'viral-hooks',
    'Create a conversation between Mira and Sasha': 'conversation',
    'Clone my voice with Grok': 'voice-grok',
    'Open my library': 'library',
    'Go to settings': 'settings',
    'Open sound apps': 'audio-apps',
    'Can you open Call to Reel?': 'call-reel',
    'Use Video Portraits: 5 frames': 'video-portraits',
  }))
    assert.equal(appShortcut(text)?.appId, id, text);
  assert.equal(
    requestedCount(appShortcut('Generate 8 viral hooks about solo travel')?.prompt, 'hooks', 10),
    8
  );
  assert.equal(appShortcut('Use Voice Studio: Hello there')?.prompt, 'Hello there');
  assert.match(appPlanningHint('Please translate the speaker into Spanish'), /voice-dub/);
  assert.equal(appPlanningHint('Hi'), '');
});

test('only direct references reuse the last export', () => {
  for (const text of ['Now upscale it to 2K', 'Dub that into French', 'Extract 4 frames from the last video'])
    assert.ok(refersToExport(text));
  for (const text of ['Upscale another photo', 'Open Video Studio: take it easy', 'Dub a new video'])
    assert.equal(refersToExport(text), false);
});

test('discussion, held requests and multi-step work stay with the planner', () => {
  for (const text of [
    'How does voice cloning work?',
    'Imagine opening my library',
    'Don’t open settings',
    'Do not start dubbing',
    'explain call to reel',
    'What is Song Studio?',
    'Dub this and then make a campaign',
    'Draft a plan for my review',
    'Generate an image of a library',
    'Write about channel mode',
    'Open settings later, not yet',
    'Brainstorm only',
    'Show me how to dub',
    'Why did you remove the background?',
    'Create a video with a voiceover',
    'Open a bank account',
  ])
    assert.equal(appShortcut(text), undefined, text);
});

test('validate drafts as data and keep interactive editors out of executable plans', () => {
  const step = {
    type: 'studio_app',
    params: {
      appId: 'voice-dub',
      prompt: ' Spanish ',
      path: 'bad',
      authorized: true,
      autoApprove: true,
      files: ['bad'],
    },
  };
  const draft = { appId: 'voice-dub', prompt: 'Spanish' };
  assert.deepEqual(readAppDraft(step.params), draft);
  const result = decodeAgentReply(
    JSON.stringify({ text: 'Review', suggestedSteps: [step] }),
    'Translate my video'
  );
  assert.deepEqual(result.suggestedSteps[0].params, draft);
  assert.deepEqual(normalizeAgentSteps(result.suggestedSteps), []);
  for (const appId of ['agent', '__proto__', 'constructor', '/admin', 'https://bad', 1, null])
    assert.throws(() => validateSuperAgentPlanSteps([{ ...step, params: { appId } }], 'run it'));
  assert.throws(() =>
    validateSuperAgentPlanSteps([step, { type: 'generate_image', params: { prompt: 'x' } }], 'do both')
  );
  assert.deepEqual(validateSuperAgentPlanSteps([step], "don't execute yet"), []);
});
test('only previews are serializable and editor parameters follow the brief', () => {
  const media = { name: 'video.mov', dataUrl: 'thumbnail', [originalFile]: { contents: 'private video' } };
  assert.deepEqual(JSON.parse(JSON.stringify(media)), { name: 'video.mov', dataUrl: 'thumbnail' });
  assert.deepEqual(new Set(dubTargets('from English to French and Spanish')), new Set(['fr', 'es']));
  assert.deepEqual(dubTargets('Dub into English (US)'), ['en-US']);
  assert.equal(voiceFormat('clean this as MP3'), 'mp3');
  assert.equal(requestedCount('capture 9 frames in 2K', 'frames', 6), 9);
  assert.equal(requestedCount('4k', 'frames', 6), 6);
});

test('merged Sound apps preserve agent shortcuts and previously stored mode-specific drafts', () => {
  for (const [label, legacy, parent, destination] of [
    ['Voice Remix', 'voice-remix', 'voice-changer', 'remix'],
    ['Voice Remixer', 'voice-remix', 'voice-changer', 'remix'],
    ['Clone with Grok', 'voice-grok', 'voice-clone', 'grok'],
    ['Professional Clone', 'voice-professional', 'voice-clone', 'professional'],
    ['Professional Voice Clone', 'voice-professional', 'voice-clone', 'professional'],
  ]) {
    assert.equal(appShortcut('Open ' + label)?.appId, legacy, label);
    assert.equal(readAppDraft({appId: legacy})?.appId, legacy);
    assert.equal(findStudioApp(legacy)?.entry.params.voiceTool, destination);
    assert.equal(searchApps(label)[0].id, parent);
    assert.ok(!studioApps.some((app) => app.id === legacy));
  }
  assert.equal(appShortcut('Open Voice Changer')?.appId, 'voice-changer');
  assert.equal(appShortcut('Open Instant Voice Clone')?.appId, 'voice-clone');
});
