import { prepareFirstShotRevision } from './firstShotRevision';
import { recoveryAdvice } from './agentRecovery';
import { proposeAgentRepair, type RepairAnalyzer } from './agentRepair';
import { quotePlan, type PlanPricer } from './agentPlanQuote';
import { bypassesInternalCredits } from './auth';
import { and, eq, asc } from 'drizzle-orm';
import { randomUUID, createHash } from 'node:crypto';
import { agentRuns, mediaJobs, users } from '../shared/schema';
import { firstShotNeedsApproval, nextRunAction, validateRunSteps, type RunStep } from '../shared/agentRun';
import { validateCampaign } from '../shared/agentCampaign';
function publicRun(row: any) { return { ...row, campaign:row.campaign?JSON.parse(row.campaign):undefined, steps: JSON.parse(row.steps), sourceImage: undefined, userId: undefined }; }
function imageSource(steps: RunStep[], i: number, fallback?: string) {
    const p = steps[i].params;
    if (p.sourceImageFromStepIndex !== undefined) {
        const s = steps[p.sourceImageFromStepIndex];
        if (!s?.resultUrl)
            throw new Error('The preceding image is not ready.');
        return s.resultUrl;
    }
    if (p.sourceImage && p.sourceImage !== 'previous_result')
        return p.sourceImage;
    return steps.slice(0, i).reverse().find(s => s.type !== 'generate_video' && s.resultUrl)?.resultUrl || fallback;
}
function restorePreviousFirstShot(step: RunStep): boolean {
    const previous = step.firstShotRevision && step.firstShotTakes?.at(-1);
    if (!previous) return false;
    step.status = 'success';
    step.jobId = previous.jobId;
    step.resultUrl = previous.url;
    step.firstShotRevision = null;
    return true;
}
export function registerAgentRuns(app: any, db: any, schedule: (id: string, userId: string, user: any) => void, readPersonasForUser: (id: string) => Promise<any[]>, price?: PlanPricer, analyzeRepair: RepairAnalyzer = proposeAgentRepair, supervision: {inspect?:(input:any)=>Promise<any>;analyze?:(run:any,work:()=>Promise<any>,model:string)=>Promise<any>} = {}) {
    const activeAnalysis = new Set<string>();
    async function advance(id: string, user: any): Promise<any> {
        let jobId: string | undefined;
        let inspection:any;
        const row = await db.transaction(async (tx: any) => {
            const [r] = await tx.select().from(agentRuns).where(and(eq(agentRuns.id, id), eq(agentRuns.userId, user.id))).for('update');
            if (!r || r.status !== 'running')
                return r;
            const steps: RunStep[] = JSON.parse(r.steps);
            const current = steps.find(s => s.status !== 'success');
            let child: any;
            if (current?.jobId) {
                [child] = await tx.select().from(mediaJobs).where(and(eq(mediaJobs.id, current.jobId), eq(mediaJobs.userId, user.id)));
                if (child)
                    child = { ...child, request: JSON.parse(child.request || '{}'), result: JSON.parse(child.result || 'null') };
            }
            let action = nextRunAction(steps, child);
            if(action.kind==='success' && !steps[action.index].reviewBeforeContinuing && r.visualReview && !['passed','accepted'].includes(steps[action.index].quality?.status||'')){
                const i=action.index;
                if(steps[i].quality?.status==='checking'){
                    if(Date.now()-Date.parse(steps[i].quality!.startedAt||'')<120000)return r;
                    steps[i].quality={status:'uncertain',summary:'The visual check was interrupted. Review the saved output before continuing.'};
                    steps[i].status='error';
                    const [saved]=await tx.update(agentRuns).set({steps:JSON.stringify(steps),status:'failed',error:steps[i].quality!.summary,updatedAt:new Date()}).where(eq(agentRuns.id,id)).returning();return saved;
                }
                const token=randomUUID();
                steps[i].resultUrl=action.url;
                steps[i].quality={status:'checking',token,startedAt:new Date().toISOString()};
                inspection={run:r,step:steps[i],index:i,token,outputUrl:action.url,sourceImage:imageSource(steps,i,r.sourceImage)};
                const [saved]=await tx.update(agentRuns).set({steps:JSON.stringify(steps),updatedAt:new Date()}).where(eq(agentRuns.id,id)).returning();return saved;
            }
            if (action.kind === 'success') {
                const step = steps[action.index];
                if (step.firstShotRevision) {
                    step.firstShotTakes = [...(step.firstShotTakes || []), {
                        jobId: step.jobId!, url: action.url, prompt: step.firstShotRevision.prompt,
                    }];
                    step.firstShotRevision = null;
                }
                steps[action.index] = { ...step, status: 'success', resultUrl: action.url };
                action = nextRunAction(steps);
            }
            let status = 'running', error: string | null = null;
            if (action.kind === 'review-first-shot')
                status = 'paused';
            else if (action.kind === 'complete')
                status = 'succeeded';
            else if (action.kind === 'fail') {
                const step = steps[action.index];
                error = action.error;
                if (restorePreviousFirstShot(step)) {
                    status = 'paused';
                } else {
                    status = 'failed';
                    step.status = 'error';
                    step.error = action.error;
                }
            }
            else if (action.kind === 'wait') {
                jobId = steps[action.index].jobId;
                // Older rows may have PostgreSQL microseconds that JS Date cannot
                // round-trip through the media worker's optimistic claim check.
                if(child?.status==='queued')await tx.update(mediaJobs).set({updatedAt:new Date()}).where(and(eq(mediaJobs.id,jobId!),eq(mediaJobs.userId,user.id),eq(mediaJobs.status,'queued')));
            }
            else {
                try {
                    const i = action.index, step = steps[i], revision = step.firstShotRevision;
                    const p = revision ? { ...step.params, prompt: revision.prompt, modelId: revision.modelId } : step.params;
                    const reviseImage = revision && step.type !== 'generate_video';
                    const source = reviseImage ? revision.sourceUrl : imageSource(steps, i, r.sourceImage);
                    let request: any, kind: string;
                    if (step.type === 'edit_image' || reviseImage) {
                        if (!source)
                            throw new Error('Choose a source image before editing.');
                        if (!revision && p.editType === 'upscaler') {
                            kind = 'upscale';
                            request = {sourceImage:source, modelId:p.modelId, targetResolution:p.targetResolution, prompt:p.prompt};
                        } else {
                            kind = 'edit';
                            request = { sourceImage: source, prompt: p.prompt, aspectRatio: p.aspectRatio, modelId: p.modelId || 'openai:gpt-image-2.6-sunburst' };
                        }
                    }
                    else if (steps[i].type === 'generate_video') {
                        kind = 'video';
                        request = { requestMode: 'studio', personaClientId: r.personaId, prompt: p.prompt, modelId: p.modelId || 'wavespeed-i2v:alibaba/wan-3.0/image-to-video', sourceImage: source, duration:p.duration, resolution:p.resolution, aspectRatio:p.aspectRatio };
                        if (!source)
                            throw new Error('Video needs a source image. Add an image step first or choose a reference.');
                    }
                    else {
                        kind = 'image';
                        const noPeople = p.usePersona === false || /\b(no people|no person|without people|object only|product only)\b/i.test(p.prompt);
                        request = noPeople ? { requestMode: 'studio', modelId: p.modelId || 'openai:gpt-image-2.6-sunburst', chatPrompt: p.prompt, isChatContext: true, additionalInstructions: p.prompt, aspectRatio: p.aspectRatio || '1:1', identityLock: false, count: 1 } : { type: 'image', persona: { id: r.personaId }, prompt: p.prompt, imageModelId: p.modelId || 'openai:gpt-image-2.6-sunburst', aspectRatio: p.aspectRatio || '1:1', strictFidelity: true };
                    }
                    jobId = randomUUID();
                    await tx.insert(mediaJobs).values({ id: jobId, agentRunId:r.id, userId: user.id, personaClientId: r.personaId, kind, status: 'queued', request: JSON.stringify(request), createdAt:new Date(),updatedAt:new Date() });
                    steps[i] = { ...steps[i], status: 'running', jobId };
                }
                catch (e) {
                    const step = steps[action.index];
                    error = e instanceof Error ? e.message : 'Could not start step';
                    if (restorePreviousFirstShot(step)) {
                        status = 'paused';
                    } else {
                        status = 'failed';
                        step.status = 'error';
                    }
                }
            }
            const [saved] = await tx.update(agentRuns).set({ steps: JSON.stringify(steps), status, error, updatedAt: new Date() }).where(eq(agentRuns.id, id)).returning();
            return saved;
        });
        if(inspection){
            let quality:any;
            try{quality=supervision.inspect?await supervision.inspect(inspection):{status:'uncertain',summary:'Visual review is unavailable. Inspect the saved output.'};}
            catch(e){quality={status:'uncertain',summary:e instanceof Error?e.message:'Visual review unavailable'};}
            if(!['passed','failed','uncertain'].includes(quality?.status))quality={status:'uncertain',summary:'The visual checker returned an invalid result.'};
            const saved=await db.transaction(async(tx:any)=>{
                const [current]=await tx.select().from(agentRuns).where(and(eq(agentRuns.id,id),eq(agentRuns.userId,user.id))).for('update');
                if(!current)return current;
                const steps:RunStep[]=JSON.parse(current.steps),s=steps[inspection.index];
                if(s?.quality?.token!==inspection.token)return current;
                s.quality={status:quality.status,summary:String(quality.summary||'Visual review inconclusive').slice(0,3000),checkedAt:new Date().toISOString()};
                s.status=quality.status==='passed'?'success':'error';
                s.error=quality.status==='passed'?undefined:`Visual review: ${s.quality.summary}`;
                const [next]=await tx.update(agentRuns).set({steps:JSON.stringify(steps),status:quality.status==='passed'?current.status:'failed',error:s.error||null,updatedAt:new Date()}).where(eq(agentRuns.id,id)).returning();return next;
            });
            return saved?.status==='running' && quality.status==='passed'?advance(id,user):saved;
        }
        if (jobId)
            schedule(jobId, user.id, user);
        return row;
    }
    app.post('/api/agent-runs/quote', async (req:any,res:any)=>{
        try {
            if(!price)return res.status(503).json({error:'Pricing unavailable. No generation was started.'});
            const steps=validateRunSteps(req.body?.steps);
            const [owner]=await db.select({email:users.email,credits:users.credits}).from(users).where(eq(users.id,req.user.id));
            if(!owner)return res.status(404).json({error:'Account not found'});
            res.json(await quotePlan(steps,price,owner.credits||0,bypassesInternalCredits(owner.email)));
        }catch(e){res.status(400).json({error:e instanceof Error?e.message:'Could not estimate plan'});}
    });
    app.post('/api/agent-runs', async (req: any, res: any) => {
        try {
            if (!process.env.CRON_SECRET) return res.status(503).json({error:'Background execution is not configured. No generation was started.'});
            const { projectId, messageId, personaId, sourceImage } = req.body || {};
            const budgetCredits=req.body?.budgetCredits;
            if(!Number.isSafeInteger(budgetCredits)||budgetCredits<1||budgetCredits>100000)return res.status(400).json({error:'Review and set a task allowance between 1 and 100,000 credits before starting.'});
            if (![projectId, messageId, personaId].every(x => typeof x === 'string' && x.length > 0 && x.length < 200))
                return res.status(400).json({ error: 'Project, message and persona are required.' });
            const steps = validateRunSteps(req.body.steps);
            const firstShotReview = req.body.firstShotReview === true;
            if (firstShotReview && steps.length < 2)
                return res.status(400).json({ error: 'First-shot review needs at least two steps.' });
            if (firstShotReview) steps[0].reviewBeforeContinuing = true;
            if (sourceImage && (typeof sourceImage !== 'string' || !/^(https:\/\/|data:image\/)/.test(sourceImage)))
                return res.status(400).json({ error: 'Invalid source image.' });
            const personas = await readPersonasForUser(req.user.id);
            if (!personas.some((p: any) => p.id === personaId))
                return res.status(400).json({ error: 'Choose a saved persona first.' });
            const id = createHash('sha256').update(JSON.stringify([req.user.id, projectId, messageId])).digest('hex');
            const [existing] = await db.select({id:agentRuns.id,personaId:agentRuns.personaId}).from(agentRuns).where(and(eq(agentRuns.id,id),eq(agentRuns.userId,req.user.id)));
            if (existing && existing.personaId !== personaId) return res.status(409).json({error:'This turn already has a plan for a different persona.'});
            // Repeated approval retrieves the same run without requiring credits
            // already consumed by it. New runs always use server-owned balance.
            if (!existing) {
                if(!price)return res.status(503).json({error:'Pricing unavailable. No generation was started.'});
                const [owner]=await db.select({email:users.email,credits:users.credits}).from(users).where(eq(users.id,req.user.id));
                if(!owner)return res.status(404).json({error:'Account not found'});
                const estimate=await quotePlan(firstShotReview ? steps.slice(0, 1) : steps,price,owner.credits||0,bypassesInternalCredits(owner.email));
                if(estimate.insufficientCredits)return res.status(402).json({error:`Insufficient credits. The priced steps need an estimated ${estimate.estimatedCredits} credits; your balance is ${estimate.balance}. No generation was started.`});
            }
            const campaign=validateCampaign(req.body.campaign,steps);
            const inserted = existing ? [] : await db.insert(agentRuns).values({ id, userId: req.user.id, projectId, messageId, personaId, steps: JSON.stringify(steps), campaign:campaign?JSON.stringify(campaign):null, sourceImage: sourceImage || null, status: 'running',budgetCredits,visualReview:req.body.visualReview!==false }).onConflictDoNothing().returning({id:agentRuns.id});
            // A concurrent approval may have won the insert for this turn.
            if (!existing && !inserted.length) {
                const [winner] = await db.select({personaId:agentRuns.personaId}).from(agentRuns).where(and(eq(agentRuns.id,id),eq(agentRuns.userId,req.user.id)));
                if (winner?.personaId !== personaId) return res.status(409).json({error:'This turn already has a plan for a different persona.'});
            }
            const row = await advance(id, req.user);
            return res.json({ run: publicRun(row) });
        }
        catch (e) {
            return res.status(400).json({ error: e instanceof Error ? e.message : 'Could not save plan' });
        }
    });
    app.get('/api/agent-runs', async (req: any, res: any) => {
        try {
            const rows = await db.select().from(agentRuns).where(and(eq(agentRuns.userId, req.user.id), eq(agentRuns.projectId, String(req.query.projectId || 'default')))).orderBy(asc(agentRuns.createdAt));
            res.json({ runs: rows.map(publicRun) });
        }
        catch {
            res.status(503).json({ error: 'Could not load background plans' });
        }
    });
    app.get('/api/agent-runs/:id/recovery',async(req:any,res:any)=>{
        const [run]=await db.select().from(agentRuns).where(and(eq(agentRuns.id,req.params.id),eq(agentRuns.userId,req.user.id)));
        if(!run)return res.status(404).json({error:'Plan not found'});
        if(run.status!=='failed')return res.status(409).json({error:'Only failed plans need recovery'});
        const steps:RunStep[]=JSON.parse(run.steps);
        const index=steps.findIndex(step=>step.status!=='success');
        res.json({index,error:run.error,advice:recoveryAdvice(run.error||''),prompt:steps[index]?.params.prompt||'',version:run.updatedAt.toISOString(),quality:steps[index]?.quality,resultUrl:steps[index]?.resultUrl,remainingSteps:steps.slice(index).map((s,j)=>({index:index+j,prompt:s.params.prompt,type:s.type}))});
    });
    app.post('/api/agent-runs/:id/allowance',async(req:any,res:any)=>{
        const limit=req.body?.budgetCredits;
        if(!Number.isSafeInteger(limit)||limit<1||limit>100000)return res.status(400).json({error:'Choose an allowance from 1 to 100,000 credits.'});
        const result=await db.transaction(async(tx:any)=>{const[r]=await tx.select().from(agentRuns).where(and(eq(agentRuns.id,req.params.id),eq(agentRuns.userId,req.user.id))).for('update');if(!r)return null;if(limit<r.usedCredits)throw new Error('The allowance cannot be lower than usage already reserved.');const[saved]=await tx.update(agentRuns).set({budgetCredits:limit,updatedAt:new Date()}).where(eq(agentRuns.id,r.id)).returning();return saved;}).catch((e:any)=>({allowanceError:e.message}));
        if(!result)return res.status(404).json({error:'Plan not found'});if(result.allowanceError)return res.status(409).json({error:result.allowanceError});return res.json({run:publicRun(result)});
    });
    app.post('/api/agent-runs/:id/repair-proposal', async (req: any, res: any) => {
        const ownerId = req.user.id;
        if (activeAnalysis.has(ownerId)) return res.status(429).json({ error: 'A repair analysis is already running. Wait for it to finish.' });
        activeAnalysis.add(ownerId);
        try {
            const [run] = await db.select().from(agentRuns).where(and(eq(agentRuns.id, req.params.id), eq(agentRuns.userId, ownerId)));
            if (!run) return res.status(404).json({ error: 'Plan not found' });
            const version = run.updatedAt.toISOString();
            if (run.status !== 'failed' || req.body?.version !== version)
                return res.status(409).json({ error: 'This plan changed. Inspect the failure again before requesting a repair.' });
            const choice = req.body?.model || 'frontier-gemini-flash';
            const proposal = await analyzeRepair({ steps: JSON.parse(run.steps), error: run.error || '', hasSourceImage: Boolean(run.sourceImage),scope:req.body?.scope==='remaining'?'remaining':'step', withModelCall: supervision.analyze ? work => supervision.analyze!(run,work,choice) : undefined }, choice);
            const [latest] = await db.select().from(agentRuns).where(and(eq(agentRuns.id, run.id), eq(agentRuns.userId, ownerId)));
            if (!latest || latest.status !== 'failed' || latest.updatedAt.toISOString() !== version)
                return res.status(409).json({ error: 'This plan changed during analysis. Inspect the failure again.' });
            return res.json({ proposal, version });
        } catch (e) {
            return res.status(502).json({ error: e instanceof Error ? e.message : 'Repair analysis failed. You can still revise the step manually.' });
        } finally { activeAnalysis.delete(ownerId); }
    });
    app.post('/api/agent-runs/:id/first-shot-revision-quote', async (req: any, res: any) => {
        try {
            if (!price) return res.status(503).json({ error: 'Pricing unavailable.' });
            const [run] = await db.select().from(agentRuns).where(and(eq(agentRuns.id, req.params.id), eq(agentRuns.userId, req.user.id)));
            if (!run) return res.status(404).json({ error: 'Plan not found.' });
            if (run.status !== 'paused') return res.status(409).json({ error: 'This plan is no longer paused for first-shot review.' });
            const steps: RunStep[] = JSON.parse(run.steps);
            const { quoteStep } = prepareFirstShotRevision(steps, req.body || {});
            const [owner] = await db.select({ email: users.email, credits: users.credits }).from(users).where(eq(users.id, req.user.id));
            if (!owner) return res.status(404).json({ error: 'Account not found.' });
            const quote = await quotePlan([quoteStep], price, owner.credits || 0, bypassesInternalCredits(owner.email));
            return res.json({ ...quote, version: run.updatedAt.toISOString(), remainingAllowance: run.budgetCredits - run.usedCredits });
        } catch (error) {
            return res.status(400).json({ error: error instanceof Error ? error.message : 'Could not estimate revision.' });
        }
    });
    app.post('/api/agent-runs/:id/:action', async (req: any, res: any) => {
        try {
            const action = req.params.action;
            if (!['stop', 'resume', 'retry', 'accept-result', 'approve-first-shot', 'revise-first-shot'].includes(action))
                return res.status(400).json({ error: 'Unsupported action' });
            const row = await db.transaction(async (tx: any) => {
                const [r] = await tx.select().from(agentRuns).where(and(eq(agentRuns.id, req.params.id), eq(agentRuns.userId, req.user.id))).for('update');
                if (!r)
                    return null;
                if (r.status === 'succeeded')
                    return r;
                // Stop prevents the next step; an already submitted provider job may finish.
                if (action === 'resume' && r.status === 'failed')
                    throw new Error('A generation failed. Review it in generation history before retrying; automatic paid retry is disabled.');
                const changes: any = { status: action === 'stop' ? 'paused' : 'running', updatedAt: new Date() };
                if (action === 'resume' || action === 'approve-first-shot') {
                    const steps: RunStep[] = JSON.parse(r.steps);
                    const awaitingReview = firstShotNeedsApproval(steps);
                    if (action === 'resume' && awaitingReview)
                        throw new Error('Approve the first shot before continuing.');
                    if (action === 'approve-first-shot') {
                        if (r.status !== 'paused' || !awaitingReview || !steps[0].resultUrl)
                            throw new Error('The first shot is not awaiting approval.');
                        if (req.body?.takeJobId !== undefined) {
                            const first = steps[0];
                            const takes = first.firstShotTakes ?? [{ jobId: first.jobId, url: first.resultUrl }];
                            const selected = takes.find(take => take.jobId === req.body.takeJobId);
                            if (!selected) throw new Error('Choose a saved first-shot take.');
                            first.resultUrl = selected.url;
                            first.jobId = selected.jobId;
                        }
                        steps[0].reviewBeforeContinuing = false;
                        changes.error = null;
                        changes.steps = JSON.stringify(steps);
                    }
                }
                if (action === 'revise-first-shot') {
                    const steps: RunStep[] = JSON.parse(r.steps);
                    if (r.status !== 'paused' || req.body?.version !== r.updatedAt.toISOString())
                        throw new Error('This plan changed. Review the latest first shot and get a new estimate.');
                    const { takes, revision } = prepareFirstShotRevision(steps, req.body || {});
                    steps[0] = {
                        ...steps[0], status: 'pending', jobId: undefined, resultUrl: undefined,
                        firstShotTakes: takes, firstShotRevision: revision,
                    };
                    changes.steps = JSON.stringify(steps);
                    changes.error = null;
                }
                if(action==='accept-result'){
                    const steps:RunStep[]=JSON.parse(r.steps),index=steps.findIndex(s=>s.status!=='success'),step=steps[index];
                    if(r.status!=='failed'||req.body?.version!==r.updatedAt.toISOString()||!step?.resultUrl||!['failed','uncertain'].includes(step.quality?.status||''))throw new Error('Inspect the current visual result before accepting it.');
                    step.status='success';step.quality={...step.quality!,status:'accepted',summary:'You reviewed and accepted this output.'};delete step.error;
                    changes.steps=JSON.stringify(steps);changes.error=null;
                }
                if (action === 'retry') {
                    if (r.status !== 'failed')
                        throw new Error('Only a failed plan can be retried.');
                    const steps: RunStep[] = JSON.parse(r.steps);
                    const index = steps.findIndex(s => s.status !== 'success');
                    if (index < 0)
                        throw new Error('No failed step to retry.');
                    if(req.body?.repairs!==undefined){
                        if(req.body.version!==r.updatedAt.toISOString())throw new Error('This plan changed. Inspect it again.');
                        const repairs=req.body.repairs;
                        if(!Array.isArray(repairs)||!repairs.length||repairs.length>steps.length-index||new Set(repairs.map((x:any)=>x.index)).size!==repairs.length)throw new Error('Invalid remaining plan repair.');
                        for(const patch of repairs){if(!Number.isInteger(patch.index)||patch.index<index||patch.index>=steps.length||steps[patch.index].status==='success'||typeof patch.prompt!=='string'||!patch.prompt.trim()||patch.prompt.length>20000)throw new Error('Only valid unfinished instructions can be revised.');steps[patch.index].params={...steps[patch.index].params,prompt:patch.prompt.trim()};}
                    }else if(req.body?.prompt!==undefined){
                        if(req.body.version!==r.updatedAt.toISOString())throw new Error('This plan changed. Inspect the failure again before applying a repair.');
                        if(typeof req.body.prompt!=='string'||!req.body.prompt.trim()||req.body.prompt.length>20000)throw new Error('A valid repair instruction is required.');
                        steps[index].params={...steps[index].params,prompt:req.body.prompt.trim()};
                    }
                    steps[index] = { type: steps[index].type, params: steps[index].params, status: 'pending', reviewBeforeContinuing: steps[index].reviewBeforeContinuing };
                    changes.steps = JSON.stringify(steps);
                    changes.error = null;
                }
                const [saved] = await tx.update(agentRuns).set(changes).where(eq(agentRuns.id, r.id)).returning();
                return saved;
            });
            if (!row)
                return res.status(404).json({ error: 'Plan not found' });
            res.json({ run: publicRun(action !== 'stop' ? await advance(row.id, req.user) : row) });
        }
        catch (e) {
            res.status(409).json({ error: e instanceof Error ? e.message : 'Could not update plan' });
        }
    });
    return async () => {
        const rows = await db.select().from(agentRuns).where(eq(agentRuns.status, 'running')).orderBy(asc(agentRuns.updatedAt)).limit(10);
        for (const row of rows)
            try {
                // Rehydrate server-owned identity: billing rules must be identical
                // whether a signed-in request or the cron worker advances a plan.
                const [owner] = await db.select({ id: users.id, email: users.email }).from(users).where(eq(users.id, row.userId));
                if (!owner) continue;
                await advance(row.id, owner);
            }
            catch (e) {
                console.warn('[agent-runs] Advance failed', row.id, e instanceof Error ? e.message : 'Unknown error');
            }
    };
}
