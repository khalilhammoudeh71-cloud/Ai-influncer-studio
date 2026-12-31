import { FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision';
import { clamp } from './motion';

// Static background with a narrow fill behind the moving silhouette. Preserve
// the original full-resolution image separately, including details at the edges.
export async function background(image: HTMLCanvasElement, signal: AbortSignal) {
  const runtime = await FilesetResolver.forVisionTasks('/skin/runtime');
  signal.throwIfAborted();
  const model = await ImageSegmenter.createFromOptions(runtime, {
    baseOptions: { modelAssetPath: '/skin/selfie.tflite', delegate: 'CPU' },
    outputConfidenceMasks: true,
    outputCategoryMask: false,
  });
  try {
    signal.throwIfAborted();
    const small = document.createElement('canvas');
    const scale = 512 / Math.max(image.width, image.height);
    const w = (small.width = Math.round(image.width * scale)),
      h = (small.height = Math.round(image.height * scale));
    const ctx = small.getContext('2d')!;
    ctx.drawImage(image, 0, 0, w, h);
    const result = model.segment(small);
    try {
      const mask = result.confidenceMasks?.[model.getLabels().indexOf('background')];
      if (!mask) return;
      const confidence = mask.getAsFloat32Array();
      const pixels = ctx.getImageData(0, 0, w, h);
      const rgba = pixels.data;
      // Extend the nearest background sample beneath the person, so a slight
      // movement never reveals a second edge of the face or hair.
      const queue = new Int32Array(w * h),
        seen = new Uint8Array(w * h);
      let n = 0;
      for (let i = 0; i < w * h; i++) {
        rgba[i * 4 + 3] = 255 * clamp((0.94 - confidence[i]) / 0.84);
        if (confidence[i] > 0.94) {
          seen[i] = 1;
          queue[n++] = i;
        }
      }
      if (n === w * h || n === 0) return;
      const extend = (i: number, j: number) => {
        if (seen[j]) return;
        seen[j] = 1;
        queue[n++] = j;
        for (let c = 0; c < 3; c++) rgba[4 * j + c] = rgba[4 * i + c];
      };
      for (let k = 0; k < n; k++) {
        const i = queue[k];
        if (i % w) extend(i, i - 1);
        if (i % w < w - 1) extend(i, i + 1);
        if (i >= w) extend(i, i - w);
        if (i < w * (h - 1)) extend(i, i + w);
      }
      return pixels;
    } finally {
      result.close();
    }
  } finally {
    model.close();
  }
}
