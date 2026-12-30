import type { AppDraft } from '../../shared/agentApps';
import type { Persona } from '../types';
import { api } from './apiService';
import { authFetch, removeBackground } from './imageService';
import {
  resolveWorkspaceValueFromStorage,
  uploadDubAudio,
  uploadWorkspaceVideo,
} from './workspaceMediaService';
import { SYNC_LIPSYNC } from '../../shared/avatarModels';
import { lipSyncVideo } from '../utils/lipSyncUpload';
import {
  actions,
  bothVersions,
  videoScale,
  cropDimensions,
  inputText,
  range,
  type Product,
  workflowTitle,
} from '../utils/agentWorkflow';
import { dubTargets, requestedCount, voiceFormat } from '../components/AgentBrief';
import { languageName } from '../../shared/dubbing';
import type { IsolationResult } from '../../shared/voiceIsolation';

export interface ActionContext {
  source: File[];
  persona?: Persona;
  model?: string;
  signal: AbortSignal;
  progress: (stage: string) => void;
  check: () => void;
  // Before any provider submission, remember the operation for status reconciliation.
  submit: (key: string, id: string) => Promise<void>;
  attempts: Record<string, string>;
}
const fileOf = (blob: Blob, name: string, type = blob.type) => new File([blob], name, { type });
async function asData(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onerror = () => reject(Error('Could not read the input file.'));
    r.onload = () => resolve(String(r.result));
    r.readAsDataURL(file);
  });
}
async function resultFile(url: string, name: string, ctx: ActionContext) {
  ctx.check();
  if (!/^(https:\/\/|data:(image|video)\/|blob:)/i.test(url))
    throw Error('Missing media output. Check Generation progress.');
  const response = await fetch(url, { signal: ctx.signal, credentials: 'omit' });
  if (!response.ok) throw Error('Could not download the output. Check Generation progress.');
  const blob = await response.blob();
  const ext = (
    {
      'image/png': 'png',
      'image/jpeg': 'jpg',
      'image/webp': 'webp',
      'video/mp4': 'mp4',
      'video/webm': 'webm',
    } as Record<string, string>
  )[blob.type.split(';')[0]];
  if (!ext) throw Error('The provider returned an unreadable media format. Check Generation progress.');
  return fileOf(blob, name + '.' + ext);
}
async function png(canvas: HTMLCanvasElement, name: string) {
  const b = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!b) throw Error('Unable to encode this frame.');
  return fileOf(b, name + '.png');
}
async function decodePhoto(file: File) {
  // Some platform codecs are available only through the native image element.
  try {
    return await createImageBitmap(file);
  } catch {
    const image = new Image();
    const url = URL.createObjectURL(file);
    try {
      image.src = url;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.getContext('2d')!.drawImage(image, 0, 0);
      return Object.assign(canvas, {
        close() {
          canvas.width = canvas.height = 0;
        },
      });
    } catch {
      throw Error('Could not decode the photo. Choose a readable JPEG, PNG or WebP image.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}
async function crop(file: File, prompt: string, index: number) {
  const [w, h] = cropDimensions(prompt);
  const image = await decodePhoto(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const scale = Math.max(w / image.width, h / image.height);
    const x = /\bleft\b/i.test(prompt) ? 0 : /\bright\b/i.test(prompt) ? 1 : 0.5;
    const y = /\btop\b/i.test(prompt) ? 0 : /\bbottom\b/i.test(prompt) ? 1 : 0.5;
    const context = canvas.getContext('2d')!;
    context.imageSmoothingQuality = 'high';
    context.drawImage(
      image,
      (w - image.width * scale) * x,
      (h - image.height * scale) * y,
      image.width * scale,
      image.height * scale
    );
    return png(canvas, 'crop-' + (index + 1) + '-' + w + 'x' + h);
  } finally {
    image.close();
  }
}
async function still(file: File, t: string) {
  const mb = await import('mediabunny');
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw Error('Choose a file with video.');
    const duration = await track.computeDuration();
    const seconds = Number(
      t.match(/\b(?:at\s+)?(\d+(?:\.\d+)?)\s*(?:s|sec|seconds?)\b/i)?.[1] ?? duration / 2
    );
    if (seconds >= duration) throw Error('Choose a frame before ' + duration.toFixed(1) + ' seconds.');
    const frame = await new mb.CanvasSink(track).getCanvas(seconds);
    if (!frame) throw Error('No video frame was available at this time.');
    const canvas = document.createElement('canvas');
    canvas.width = frame.canvas.width;
    canvas.height = frame.canvas.height;
    canvas.getContext('2d')!.drawImage(frame.canvas, 0, 0);
    return png(canvas, 'frame-' + seconds.toFixed(2));
  } finally {
    input.dispose();
  }
}

const marketing: Record<string, string> = {
  'brand-deal': 'analyze-brand-deal',
  'media-kit': 'generate-media-kit',
  'viral-hooks': 'viral-hooks',
  'ab-tester': 'ab-test-captions',
  'platform-adapter': 'adapt-content',
  'avatar-profiler': 'audience-profile',
  'repurpose-studio': 'repurpose-content',
  'dream-collab': 'dream-collab',
  'comment-intelligence': 'analyze-comments',
};
function readable(value: unknown): string {
  if (Array.isArray(value)) return value.map(readable).filter(Boolean).join('\n\n');
  if (value && typeof value === 'object')
    return Object.entries(value)
      .map(([k, v]) => k.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ') + ' · ' + readable(v))
      .join('\n');
  return value == null ? '' : String(value);
}
async function analyze(d: AppDraft, input: Product, ctx: ActionContext): Promise<Product> {
  const data = input.text || inputText(d);
  const body: Record<string, unknown> = { persona: ctx.persona };
  switch (d.appId) {
    case 'brand-deal':
      body.dealText = data;
      break;
    case 'viral-hooks':
      body.topic = data;
      body.count = Math.min(15, Math.max(5, requestedCount(d.prompt, 'hooks', 10)));
      break;
    case 'ab-tester': {
      const [a, b] = data.split(/\s+(?:vs\.?|versus)\s+|\n+/i).filter(Boolean);
      if (!a || !b) throw Error('Provide two captions separated by “vs”.');
      body.captionA = a;
      body.captionB = b;
      break;
    }
    case 'platform-adapter':
    case 'repurpose-studio':
      body.content = data;
      break;
    case 'comment-intelligence':
      body.comments = data.split('\n').filter((s) => s.trim());
      break;
  }
  await ctx.submit('analysis', crypto.randomUUID());
  const response = await authFetch('/api/' + marketing[d.appId], {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: ctx.signal,
  });
  const out = await response.json();
  if (!response.ok || out?.error) throw Error(out?.error || 'Analysis failed.');
  const text =
    d.appId === 'viral-hooks' && Array.isArray(out)
      ? out
          .map((row) => row?.hook)
          .filter((v) => typeof v === 'string' && v.trim())
          .join('\n')
      : readable(out);
  if (!text.trim()) throw Error('The tool returned no usable text.');
  return { files: [], text };
}
function wait(signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, 4000);
    function abort() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener('abort', abort, { once: true });
  });
}
async function voice(d: AppDraft, input: Product, ctx: ActionContext): Promise<Product> {
  const { decodeIsolation, readVoiceMedia, prepareVoiceUpload } = await import('../utils/voiceMedia');
  const { exportVoice } = await import('../utils/voiceExport');
  const { audioBufferToWavBlob } = await import('../utils/audioUtils');
  const { DEFAULT_VOICE_MIX, enhanceVoice } = await import('../utils/voiceEnhancer');
  ctx.progress('Reading the audio track');
  const file = input.files[0];
  const source = await readVoiceMedia(file);
  const format = voiceFormat(d.prompt);
  const files: File[] = [];
  async function save(buffer: AudioBuffer, name: string) {
    ctx.check();
    let peak = 0;
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
    if (!Number.isFinite(peak) || peak < 0.0001)
      throw Error('The output audio is silent. Check the original recording.');
    ctx.progress('Encoding ' + format.toUpperCase());
    const blob =
      format === 'wav'
        ? audioBufferToWavBlob(buffer)
        : await exportVoice(format, buffer, source.video ? file : undefined);
    files.push(
      fileOf(
        blob,
        name + '.' + format,
        format === 'mp4'
          ? 'video/mp4'
          : format === 'm4a'
            ? 'audio/mp4'
            : format === 'mp3'
              ? 'audio/mpeg'
              : 'audio/wav'
      )
    );
  }
  ctx.check();
  if (d.appId === 'voice-isolate') {
    let result: IsolationResult;
    if (ctx.attempts.isolate) result = await api.voice.elevenLabsToolStatus(ctx.attempts.isolate);
    else {
      const audio = await prepareVoiceUpload(source.original);
      const operationId = crypto.randomUUID();
      ctx.progress('Removing noise and identifying speakers');
      await ctx.submit('isolate', operationId);
      result = await api.voice.runElevenLabsTool({
        action: 'enhance',
        operationId,
        audio: [audio],
        detectSpeakers: true,
      });
    }
    if (result.status !== 'ready' || !result.audioUrl)
      throw Error(result.message || 'Isolation is unconfirmed. Check the existing operation.');
    const clean = await decodeIsolation(
      await resolveWorkspaceValueFromStorage(result.audioUrl),
      source.original
    );
    const tracks = result.speakers || [];
    const main = tracks.length && !/\b(?:all|both) (?:speakers|voices)\b/i.test(d.prompt);
    const out = enhanceVoice(clean.getChannelData(0), clean.sampleRate, tracks, {
      ...DEFAULT_VOICE_MIX,
      speaker: main ? 0 : -1,
    });
    const buffer = new AudioBuffer({
      numberOfChannels: 1,
      length: clean.length,
      sampleRate: clean.sampleRate,
    });
    buffer.copyToChannel(out.samples, 0);
    await save(buffer, 'enhanced');
    return { files, note: main ? 'Main speaker selected.' : result.message || 'Full voice track enhanced.' };
  }
  const targets = dubTargets(d.prompt);
  let audio = '';
  for (const target of targets) {
    ctx.check();
    let id = ctx.attempts[target];
    if (!id) {
      if (!audio) {
        const available = await api.dubbing.availability();
        if (!available.available) throw Error(available.reason || 'Dubbing unavailable.');
        ctx.check();
        const encoded = await exportVoice('mp3', source.original);
        ctx.check();
        audio = await uploadDubAudio(encoded);
      }
      id = crypto.randomUUID();
      await ctx.submit(target, id);
      await api.dubbing.submit({ id, audio, target, source: 'auto', authorized: true, preserve: true });
    }
    for (let tries = 0; ; tries++) {
      ctx.check();
      ctx.progress('Checking ' + languageName(target) + ' · ' + (files.length + 1) + ' of ' + targets.length);
      const state = await api.dubbing.status(id);
      const track = state.tracks.find((t) => t.code === target);
      if (track?.audio) {
        ctx.check();
        const downloaded = await api.dubbing.download(id, track.id, 'audio');
        const buffer = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(
          await downloaded.arrayBuffer()
        );
        await save(buffer, 'dub-' + target);
        break;
      }
      if ([track?.status, state.status].some((s) => s && ['failed', 'rejected', 'stale'].includes(s)))
        throw Error(
          'Dubbing could not finish for ' + languageName(target) + '. Check the project before retrying.'
        );
      if (tries >= 180) throw Error('Dubbing is still unconfirmed. Check the same project again.');
      await wait(ctx.signal);
    }
  }
  return { files, note: targets.map(languageName).join(', ') };
}
// Use the video track's display dimensions (including rotation) and retain audio.
async function resizeVideo(file: File, d: AppDraft, ctx: ActionContext, progress: (n: number) => void) {
  const mb = await import('mediabunny');
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw Error('Choose a readable video.');
    const audio = await input.getPrimaryAudioTrack();
    const w = await track.getDisplayWidth(),
      h = await track.getDisplayHeight();
    const scale = (/\b4k\b/i.test(d.prompt) ? 3840 : 2048) / Math.max(w, h);
    if (scale <= 1)
      return {
        files: [file],
        note: 'The original already meets the requested resolution. No resize needed.',
      };
    const width = 2 * Math.max(1, Math.round((w * scale) / 2)),
      height = 2 * Math.max(1, Math.round((h * scale) / 2));
    const { MediaBlob } = await import('../utils/mediaBlob');
    const videoFile = new MediaBlob();
    const target = new mb.StreamTarget(
      new WritableStream<import('mediabunny').StreamTargetChunk>({
        write: (chunk) => videoFile.write(chunk),
      }),
      { chunked: true, chunkSize: 4 * 1024 * 1024 }
    );
    const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: false }), target });
    const job = await mb.Conversion.init({
      input,
      output,
      tracks: 'primary',
      video: {
        codec: 'avc',
        width,
        height,
        fit: 'contain',
        quality: mb.QUALITY_HIGH,
        allowTransformationMetadata: false,
      },
    });
    if (!job.isValid || !job.utilizedTracks.includes(track) || (audio && !job.utilizedTracks.includes(audio)))
      throw Error('Unable to keep the video and audio tracks in this browser.');
    job.onProgress = progress;
    ctx.check();
    const abort = () => {
      void job.cancel().catch(() => {});
    };
    ctx.signal.addEventListener('abort', abort, { once: true });
    try {
      await job.execute();
    } finally {
      ctx.signal.removeEventListener('abort', abort);
    }
    ctx.check();
    return {
      files: [
        new File([videoFile.finish('video/mp4')], 'video-' + width + 'x' + height + '.mp4', {
          type: 'video/mp4',
        }),
      ],
      note: width + ' × ' + height + ' pixels',
    };
  } finally {
    input.dispose();
  }
}

export async function performAction(d: AppDraft, input: Product, ctx: ActionContext): Promise<Product> {
  ctx.check();
  if (marketing[d.appId]) return analyze(d, input, ctx);
  const [file, second] = input.files;
  const files: File[] = [];
  const progress = (n: number) => ctx.progress(workflowTitle(d) + ' · ' + Math.round(n * 100) + '%');
  if (videoScale(d)) {
    const scaled = await resizeVideo(file, d, ctx, progress);
    return scaled.files[0] === file ? { ...input, note: scaled.note } : scaled;
  }
  switch (d.appId) {
    case 'lip-sync': {
      const { talkingAvatarJob } = await import('./mediaJobService');
      const original = ctx.source.find((f) => f.type.startsWith('video/'));
      const speech = input.files.find((f) => f.type.startsWith('audio/'));
      if (!original || !speech) throw Error('Lip sync needs a video and the new voice track.');
      ctx.check();
      const video = await uploadWorkspaceVideo(lipSyncVideo(original));
      const audioUrl = await asData(speech);
      await ctx.submit('sync', crypto.randomUUID());
      const result = await talkingAvatarJob(ctx.persona?.id, {
        video,
        model: SYNC_LIPSYNC,
        audioUrl,
        script: '',
        voiceName: 'custom-upload',
        engine: 'fal',
      });
      files.push(await resultFile(result.videoUrl, 'lip-sync', ctx));
      return { files, libraryId: result.jobId ? 'media-job-' + result.jobId + '-0' : undefined };
    }
    case 'voice-isolate':
    case 'voice-dub':
      return voice(d, input, ctx);
    case 'crop':
      for (const f of input.files) {
        ctx.check();
        files.push(await crop(f, d.prompt, files.length));
      }
      break;
    case 'frame':
      files.push(await still(file, d.prompt));
      break;
    case 'video-portraits': {
      const { extractPortraits } = await import('../components/portraitExtraction');
      const n = requestedCount(d.prompt, 'frames', 6);
      const set = await extractPortraits(
        file,
        n,
        false,
        (label, v) => ctx.progress(label + ' · ' + Math.round(v * 100) + '%'),
        ctx.signal
      );
      set.frames.forEach((f, i) => files.push(fileOf(f.blob, 'portrait-' + (i + 1) + '.jpg')));
      if (files.length < n && files.length > 0)
        return { files, note: 'Found ' + files.length + ' distinct portraits out of ' + n + ' requested.' };
      break;
    }
    case 'video-skin': {
      const { enhanceVideo } = await import('../components/videoSkinEngine');
      const blob = await enhanceVideo(file, 'Face & body', 0.5, progress, ctx.signal);
      files.push(fileOf(blob, 'enhanced.mp4', 'video/mp4'));
      break;
    }
    case 'video-retake': {
      const { spliceRange, checkRange, videoLength } = await import('../components/retakeVideo');
      const [from, to] = range(d.prompt)!;
      checkRange(from, to, await videoLength(file));
      if (to - from > 30) throw Error('Select up to 30 seconds for the retake.');
      files.push(fileOf(await spliceRange(file, second, from, to, progress), 'retake.mp4', 'video/mp4'));
      break;
    }
    case 'skin-enhancer':
    case 'beautify': {
      const { retouchPhoto } = await import('../components/skinFilter');
      for (const f of input.files) {
        ctx.check();
        const result = await retouchPhoto(await asData(f), 'Face', 0.5, d.appId === 'beautify');
        files.push(await resultFile(result, 'retouched-' + (files.length + 1), ctx));
      }
      break;
    }
    case 'library': {
      if (!ctx.persona) throw Error('Choose a saved persona.');
      const saving = bothVersions(d) ? [ctx.source[0], file] : input.files;
      for (const [i, f] of saving.entries()) {
        ctx.check();
        const video = f.type.startsWith('video/');
        const url = video ? await uploadWorkspaceVideo(f) : await asData(f);
        // The library endpoint upserts by account and client ID. Reuse both
        // automatic media-job saves and an interrupted explicit save.
        if (!ctx.attempts['save-' + i])
          await ctx.submit(
            'save-' + i,
            f === file && input.libraryId ? input.libraryId : crypto.randomUUID()
          );
        ctx.check();
        const saved = await api.images.create(ctx.persona.id, {
          id: ctx.attempts['save-' + i],
          url,
          mediaType: video ? 'video' : 'image',
          timestamp: Date.now(),
          model: 'Super Agent',
          prompt: f.name,
        });
        if (!saved?.id || !saved.url) throw Error('Library save unconfirmed. Check Library.');
      }
      return { ...input, note: 'Saved ' + saving.length + ' to ' + ctx.persona.name + '’s Library.' };
    }
    case 'video-edit': {
      const { queueEdit } = await import('./mediaJobService');
      await ctx.submit('edit', crypto.randomUUID());
      const result = await queueEdit(
        ctx.persona?.id,
        file,
        { modelId: ctx.model, prompt: d.prompt, strength: 0.7 },
        ctx.progress
      );
      files.push(await resultFile(result.videoUrl, 'edited', ctx));
      break;
    }
    default: {
      const { upscaleImageJob, editImageJob } = await import('./mediaJobService');
      const src = await asData(file);
      const service = actions.get(d.appId)?.service;
      if (!['upscaler', 'bg-remover'].includes(d.appId) && service !== 'Image editor')
        throw Error('Open the editor for this task.');
      await ctx.submit('image', crypto.randomUUID());
      const result =
        d.appId === 'upscaler'
          ? await upscaleImageJob(ctx.persona?.id, src, ctx.model!, /\b2k\b/i.test(d.prompt) ? '2k' : '4k')
          : d.appId === 'bg-remover'
            ? await removeBackground(src)
            : await editImageJob(ctx.persona?.id, src, workflowTitle(d) + '. ' + d.prompt, ctx.model!);
      if (!result.imageUrl || result.imageUrl === src)
        throw Error('The edit returned the original image. Review the instructions.');
      files.push(await resultFile(result.imageUrl, d.appId, ctx));
      if ('jobId' in result && result.jobId) return { files, libraryId: 'media-job-' + result.jobId + '-0' };
    }
  }
  return { files };
}
export async function inspectProduct(d: AppDraft, result: Product) {
  if (d.appId === 'library' && result.note) return;
  if (actions.get(d.appId)?.output === 'text') {
    if (!result.text?.trim()) throw Error('The tool returned empty text.');
    return;
  }
  if (!result.files.length) throw Error('No usable media was produced. Try a different source.');
  for (const file of result.files) {
    if (!file.size) throw Error('The exported file is empty.');
    if (file.type.startsWith('image/')) {
      const bitmap = await decodePhoto(file);
      try {
        if (d.appId === 'crop') {
          const [w, h] = cropDimensions(d.prompt);
          if (bitmap.width !== w || bitmap.height !== h)
            throw Error('Unexpected crop dimensions. Choose a different size.');
        }
        if (!bitmap.width || !bitmap.height) throw Error('Unreadable image.');
        const probe = document.createElement('canvas');
        probe.width = probe.height = 32;
        const context = probe.getContext('2d')!;
        context.drawImage(bitmap, 0, 0, 32, 32);
        if (!context.getImageData(0, 0, 32, 32).data.some((value, i) => i % 4 === 3 && value))
          throw Error('The image is completely transparent. Check your source photo.');
      } finally {
        bitmap.close();
      }
    } else if (file.type.startsWith('video/')) {
      const mb = await import('mediabunny');
      const media = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
      try {
        const video = await media.getPrimaryVideoTrack();
        const seconds = await video?.computeDuration();
        if (!video || !seconds || !Number.isFinite(seconds) || seconds <= 0)
          throw Error('The video has no playable frames.');
        if (videoScale(d)) {
          const max = Math.max(await video.getDisplayWidth(), await video.getDisplayHeight());
          if (max < (/\b4k\b/i.test(d.prompt) ? 3840 : 2048))
            throw Error('Video resolution was below the requested size.');
        }
        if (
          ['voice-dub', 'voice-isolate', 'lip-sync'].includes(d.appId) &&
          !(await media.getPrimaryAudioTrack())
        )
          throw Error('The video is missing its audio track.');
      } finally {
        media.dispose();
      }
    } else if (!file.type.startsWith('audio/')) throw Error('Unrecognized output format.');
  }
}
