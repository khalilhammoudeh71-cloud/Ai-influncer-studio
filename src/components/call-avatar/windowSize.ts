import { clamp } from './motion';
export type Layout = { x: number; y: number; width: number };
type View = { width: number; height: number; photoAspect?: number };
// Keep controls in their own bands. A tall or wide reference always fits with
// its original aspect ratio, even when its minimum window is constrained.
export function fitWindow(view: View, desired?: Partial<Layout>) {
  const aspect = clamp(view.photoAspect || 0.6, 0.48, 1.85);
  const bars = view.photoAspect ? 116 : 0;
  const available = Math.max(1, view.height - 16);
  const max = Math.max(
    1,
    Math.min(
      Math.floor(view.width - 16),
      Math.max(view.photoAspect ? 156 : 1, Math.floor((available - bars) * aspect)),
    ),
  );
  const min = Math.min(156, max);
  const initial = view.photoAspect
    ? Math.min(view.width * 0.43, view.height * 0.35 * aspect, view.height * 0.48)
    : Math.min(view.width * 0.34, view.height * 0.24);
  const width = clamp(Math.round(desired?.width ?? initial), min, max);
  const height = Math.min(available, Math.round(width / aspect) + bars);
  const x = clamp(desired?.x ?? view.width - width - 16, 8, view.width - width - 8);
  const y = clamp(desired?.y ?? (view.height - height) * 0.5, 8, view.height - height - 8);
  return { width, height, x, y, max, min };
}
export function resizeWindow(view: View, rect: Layout, width: number) {
  const fitted = fitWindow(view, { width });
  return fitWindow(view, { width: fitted.width, x: rect.x + rect.width - fitted.width, y: rect.y });
}
