import test from 'node:test';
import assert from 'node:assert/strict';
import {
  actions,
  workflowRequest,
  executableApps,
  workflowProblem,
  selectModel,
  chooseShot,
  editingPlan,
  repairSuggestion,
} from './agentWorkflow';
import {
  executeFlow,
  flowKey,
  canReconcile,
  interrupted,
  requiresApproval,
  type FlowRun,
} from './agentFlowRun';
import { findStudioApp } from '../../shared/agentApps';
import { validateRunSteps } from '../../shared/agentRun';
import { defaults, banana, seedEdit } from '../../shared/studioRouting';
import { upscaleId } from '../../shared/photoFrame';

const photo = new File(['img'], 'camera.jpg', { type: 'image/jpeg' });
const clip = new File(['clip'], 'clip.mp4', { type: 'video/mp4' });
const track = new File(['speech'], 'speaker.wav', { type: 'audio/wav' });
const request =
  'Take this video, isolate my voice, enhance it, dub it into Spanish, synchronize my lips, upscale the video and save both versions to my library.';
const scope = { owner: 'alice', project: 'p', persona: '', message: 'turn' };
const makeRun = (prompt = 'Crop this to a square then crop it for a story', source = [photo]): FlowRun => ({
  scope,
  key: flowKey(scope),
  source,
  steps: workflowRequest(prompt)!,
  models: [],
  completed: [],
  attempts: {},
  status: 'running',
  stage: 'Starting',
  updated: 0,
});
const controls = (): Parameters<typeof executeFlow>[1] => ({
  confirmed: false,
  permission: false,
  signal: new AbortController().signal,
  owner: () => scope.owner,
  report: () => {},
  persist: async () => {},
  inspect: async () => {},
  perform: async (_step, p) => p,
});
test('each automated tool belongs to the Studio catalog', () => {
  for (const key of actions.keys()) assert.ok(findStudioApp(key), key);
});
test('no execution for planning, navigation, refusals or partially recognized sequences', () => {
  for (const prompt of [
    'Open crop',
    'Could you open the image upscaler',
    'How can I crop this?',
    'Don’t crop it',
    'Crop it then post it',
    'Crop then delete my profile',
    'Prepare a plan for cropping',
    'Wait before cropping',
    'Show me how to dub a video',
    'Crop this and then invent a tool',
  ])
    assert.equal(workflowRequest(prompt), undefined, prompt);
  assert.equal(executableApps([{ appId: 'crop' }], 'Open crop'), undefined);
  assert.equal(executableApps([{ appId: 'library' }], 'crop it'), undefined);
  assert.equal(executableApps([{ appId: 'external-job' }], 'do that'), undefined);
  assert.deepEqual(
    executableApps(
      [{ appId: 'crop', prompt: '1:1', modelId: 'unsafe', approved: true, endpoint: 'override' }],
      'crop'
    ),
    [{ appId: 'crop', prompt: '1:1' }]
  );
});
test('mixed media preflight checks every transition before dispatch', () => {
  const plan = workflowRequest(request)!;
  assert.deepEqual(
    plan.map((s) => s.appId),
    ['voice-isolate', 'voice-dub', 'lip-sync', 'upscaler', 'library']
  );
  assert.equal(workflowProblem(plan, [clip], true), undefined);
  assert.match(workflowProblem(plan, [track], true)!, /video/i);
  assert.match(workflowProblem(plan, [clip], false)!, /persona/i);
  assert.equal(workflowProblem(workflowRequest('Lip sync my video')!, [clip, track], true), undefined);
  assert.match(workflowProblem(workflowRequest('Dub my audio then crop it')!, [track], true)!, /language/i);
  assert.match(
    workflowProblem(workflowRequest('Dub my audio into English then crop it')!, [track], true)!,
    /step 2/
  );
  assert.equal(
    workflowProblem(workflowRequest('Extract a frame at 1 second then crop it for a story')!, [clip], false),
    undefined
  );
  assert.match(
    workflowProblem(workflowRequest('Extract 6 frames then upscale them')!, [clip], true)!,
    /one source/i
  );
});
test('quality, cost, speed, compatibility and selected Studio mode influence routing', () => {
  const slow = 'openai:gpt-image-2.6-sunburst',
    fast = 'openai:gpt-image-2.6-flare';
  const models = [
    { id: banana, name: 'B', price: 0.01 },
    { id: slow, name: 'Detail', price: 0.12 },
    { id: fast, name: 'F', price: 0.03 },
    { id: 'unknown', name: 'Unsupported', price: 0.001 },
  ];
  assert.equal(selectModel('expression', defaults, 'fast', models), fast);
  assert.equal(selectModel('expression', defaults, 'economy', models), banana);
  assert.equal(selectModel('expression', defaults, 'premium', models), slow);
  assert.equal(selectModel('expression', { ...defaults, adult: true }, 'premium', models), undefined);
  assert.equal(
    selectModel('expression', { ...defaults, adult: true }, 'studio', [
      ...models,
      { id: seedEdit, name: 'E' },
    ]),
    seedEdit
  );
  const videoModels = ['wavespeed-i2v:kling/avatar', 'wavespeed-i2v:wan/fast', 'wavespeed-i2v:kling/pro'].map(
    (id, i) => ({ id, name: id, price: i + 1 })
  );
  assert.equal(
    chooseShot({ type: 'generate_video', params: { sourceImage: 'previous_result' } }, 'premium', defaults, {
      models,
      editModels: [],
      videoModels,
    }),
    videoModels[2].id
  );
});
test('background edit plans keep their dependencies and use only the dedicated upscaler', () => {
  const plan = editingPlan(
    [
      { appId: 'expression', prompt: 'Smiling' },
      { appId: 'upscaler', prompt: 'Upscale it to 2k' },
      { appId: 'library', prompt: '' },
    ],
    [banana, upscaleId]
  )!;
  const valid = validateRunSteps(plan);
  assert.equal(valid.length, 2);
  assert.equal(valid[1].params.targetResolution, '2k');
  assert.equal(valid[1].params.sourceImageFromStepIndex, 0);
  assert.equal(valid[1].params.modelId, upscaleId);
  assert.throws(() =>
    validateRunSteps([{ type: 'edit_image', params: { modelId: upscaleId, prompt: 'a' } }])
  );
  assert.throws(() =>
    validateRunSteps([
      { type: 'edit_image', params: { editType: 'upscaler', targetResolution: '9k', prompt: 'a' } },
    ])
  );
  assert.equal(editingPlan([{ appId: 'crop', prompt: '' }], [banana]), undefined);
});
test('approval and voice rights are required even on resume', async () => {
  const run = makeRun('Clean up my voice and then dub it into Spanish', [clip]);
  assert.ok(requiresApproval(run.steps));
  let calls = 0;
  const cfg = {
    ...controls(),
    perform: async () => {
      calls++;
      return { files: [track] };
    },
  };
  await assert.rejects(executeFlow(run, cfg), /Review/);
  await assert.rejects(executeFlow(run, { ...cfg, confirmed: true }), /permission/);
  assert.equal(calls, 0);
});
test('verified output is the next input, a completed run never dispatches again', async () => {
  const run = makeRun();
  assert.equal(requiresApproval(run.steps), false);
  const saved: FlowRun[] = [];
  let calls = 0;
  const cfg = {
    ...controls(),
    persist: async (r: FlowRun) => {
      saved.push(r);
    },
    perform: async (_d: any, p: any) => {
      assert.equal(p.files[0], calls === 0 ? photo : track);
      calls++;
      return { files: [track] };
    },
  };
  const done = await executeFlow(run, cfg);
  assert.equal(done.status, 'done');
  assert.equal(saved.at(-1)?.source.length, 0);
  assert.equal(done.completed.length, 2);
  await executeFlow(done, cfg);
  assert.equal(calls, 2);
});
test('bad output blocks downstream work and resume picks up at the failed step', async () => {
  const run = makeRun();
  let i = 0;
  const failed = await executeFlow(run, {
    ...controls(),
    inspect: async () => {
      if (++i === 2) throw Error('Unreadable video codec');
    },
  });
  assert.equal(failed.status, 'failed');
  assert.match(repairSuggestion(failed.error!), /MP4/);
  assert.equal(failed.completed.length, 1);
  const done = await executeFlow(failed, {
    ...controls(),
    inspect: async () => {
      i++;
    },
  });
  assert.equal(done.status, 'done');
  assert.equal(i, 3);
});
test('owner changes and aborts stop downstream work, preserving completed files', async () => {
  for (const change of ['owner', 'stop']) {
    let owner: string | null = scope.owner;
    const c = new AbortController();
    const failed = await executeFlow(makeRun(), {
      ...controls(),
      owner: () => owner,
      signal: c.signal,
      perform: async (d, p) => {
        if (change === 'owner') owner = null;
        else c.abort();
        return p;
      },
    });
    assert.equal(failed.status, 'stopped');
    assert.equal(failed.completed.length, 1);
  }
  await assert.rejects(
    executeFlow({ ...makeRun(), scope: { ...scope, persona: 'other' } }, controls()),
    /persona/
  );
  assert.notEqual(flowKey(scope), flowKey({ ...scope, project: 'p2' }));
});
test('checkpoint precedes paid dispatch, reconnect queries the same voice job', async () => {
  const run = makeRun('Clean my voice', [clip]);
  const saved: FlowRun[] = [];
  const cfg = {
    ...controls(),
    confirmed: true,
    permission: true,
    persist: async (r: FlowRun) => {
      saved.push(r);
    },
  };
  const failed = await executeFlow(run, {
    ...cfg,
    perform: async (_, __, ctx) => {
      await ctx.submit('isolate', 'job');
      assert.equal(saved.at(-1)?.attempts.isolate, 'job');
      throw Error('timeout');
    },
  });
  assert.ok(canReconcile(failed));
  assert.equal(interrupted(saved[1]).status, 'failed');
  const done = await executeFlow(failed, {
    ...cfg,
    perform: async (_, __, ctx) => {
      assert.equal(ctx.attempts.isolate, 'job');
      await assert.rejects(ctx.submit('isolate', 'job2'), /Duplicate/);
      return { files: [track] };
    },
  });
  assert.equal(done.status, 'done');
  assert.deepEqual(done.attempts, {});
});
test('unconfirmed paid edits cannot be resubmitted and storage failure prevents dispatch', async () => {
  const run = makeRun('Upscale this photo');
  const cfg = { ...controls(), confirmed: true };
  const unknown = await executeFlow(run, {
    ...cfg,
    perform: async (_, __, ctx) => {
      await ctx.submit('edit', 'job');
      throw Error('network');
    },
  });
  assert.equal(canReconcile(unknown), false);
  await assert.rejects(executeFlow(unknown, cfg), /original submission/);
  let sent = false;
  const failed = await executeFlow(run, {
    ...cfg,
    persist: async () => {
      throw Error('quota');
    },
    perform: async (_, p) => {
      sent = true;
      return p;
    },
  });
  assert.equal(sent, false);
  assert.equal(failed.status, 'failed');
});
