import { frameGeometry } from './videoTurn';
import { clamp } from './motion';
export type Layout = { x: number; y: number; width: number };
type View = { width: number; height: number; photoAspect?: number };
// Controls overlay the picture. Short landscape windows still need room for them.
export function fitWindow(view: View, desired?: Partial<Layout>) {
  const aspect = clamp(view.photoAspect || 0.6, 0.48, 1.85);
  const available = Math.max(1, view.height - 16);
  const max = Math.max(
    1,
    Math.min(
      Math.floor(view.width - 16),
      Math.max(view.photoAspect ? 156 : 1, Math.floor(available * aspect)),
    ),
  );
  const min = Math.min(156, max);
  const initial = view.photoAspect
    ? Math.min(view.width * 0.58, view.height * 0.62 * aspect, view.height * 0.68)
    : Math.min(view.width * 0.34, view.height * 0.24);
  const width = clamp(Math.round(desired?.width ?? initial), min, max);
  const height = Math.min(available, Math.max(view.photoAspect ? 230 : 0, Math.round(width / aspect)));
  const x = clamp(desired?.x ?? view.width - width - 16, 8, view.width - width - 8);
  const y = clamp(desired?.y ?? (view.height - height) * 0.5, 8, view.height - height - 8);
  return { width, height, x, y, max, min };
}
export function resizeWindow(view: View, rect: Layout, width: number) {
  const fitted = fitWindow(view, { width });
  return fitWindow(view, { width: fitted.width, x: rect.x + rect.width - fitted.width, y: rect.y });
}

export type Framing = number | 'fill';

// The stream includes padding to meet the renderer's supported ratios.
// Size the actual reference first, then position that padded stream inside it.
export function stageLayout(
  w: number, h: number, sourceWidth: number, sourceHeight: number, zoom: Framing,
  pan = { x: 0, y: 0 },
) {
  const fit = Math.min(w / sourceWidth, h / sourceHeight);
  const fill = Math.max(w / sourceWidth, h / sourceHeight);
  const scale = zoom === 'fill' ? fill : fit * zoom;
  const width = sourceWidth * scale, height = sourceHeight * scale;
  const padded = frameGeometry(sourceWidth, sourceHeight);
  // A portrait usually starts just above the hairline. Keep the top in
  // view on zoom, and allow the caller to drag to reframe.
  const left = width <= w ? (w - width) / 2 : clamp((w - width) / 2 + pan.x, w - width, 0);
  const top = height <= h ? (h - height) / 2 : clamp(pan.y, h - height, 0);
  return {
    left, top, width, height,
    videoWidth: padded.width * scale, videoHeight: padded.height * scale,
    magnification: scale / fit,
  };
}
