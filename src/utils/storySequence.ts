import { runInOrder } from '../../shared/orderedTasks';

export type StoryClip = {videoUrl: string; modelId?: string; lastFrameUrl?: string};
type StoryJob = {
  descriptions: string[];
  source?: string;
  clips: StoryClip[];
  generate(prompt: string, source?: string): Promise<{videoUrl: string; model?: string}>;
  frame(url: string): Promise<string>;
  signal: AbortSignal;
  onStart(index: number): void;
  onClip(index: number, clip: StoryClip): void;
};

/** The editor owns the checkpoint for an unchanged sequence. Publish each paid
 * result before sampling it so an extraction retry never buys the clip again. */
export async function renderStoryVideo(job: StoryJob) {
  let source = job.source;
  await runInOrder(job.descriptions, async (description, index) => {
    job.signal.throwIfAborted();
    let clip = job.clips[index];
    if (!clip) {
      job.onStart(index);
      const result = await job.generate(`Segment ${index + 1}: ${description}`, source);
      job.signal.throwIfAborted();
      if (!result.videoUrl) throw new Error(`Segment ${index + 1} returned no video.`);
      clip = { videoUrl: result.videoUrl, modelId: result.model };
      job.clips[index] = clip;
      job.onClip(index, clip);
    }
    if (index === job.descriptions.length - 1) return;
    if (!clip.lastFrameUrl) {
      job.onStart(index);
      const frame = await job.frame(clip.videoUrl);
      job.signal.throwIfAborted();
      if (!frame) throw new Error(`Could not read the last frame of segment ${index + 1}.`);
      clip = { ...clip, lastFrameUrl: frame };
      job.clips[index] = clip;
      job.onClip(index, clip);
    }
    source = clip.lastFrameUrl;
  });
  return job.clips.map(clip => clip.videoUrl);
}
