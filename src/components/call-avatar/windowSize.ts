import { clamp } from './motion';
export type Layout = { x: number; y: number; width: number };
type View = { width: number; height: number };
const aspect = 3 / 5;
export function fitWindow(view: View, desired?: Partial<Layout>) {
  const max = Math.max(1, Math.floor(Math.min(view.width - 16, (view.height - 16) * aspect)));
  const min = Math.min(156, max);
  const width = clamp(
    Math.round(desired?.width ?? Math.min(view.width * 0.34, view.height * 0.24)),
    min,
    max,
  );
  const height = Math.round(width / aspect);
  const x = clamp(desired?.x ?? view.width - width - 16, 8, view.width - width - 8);
  const y = clamp(desired?.y ?? (view.height - height) * 0.5, 8, view.height - height - 8);
  return { width, height, x, y, max, min };
}

// Keep the opposite corner anchored unless it would push the window off screen.
export function resizeWindow(view: View, rect: Layout, width: number) {
  const fitted = fitWindow(view, { width });
  return fitWindow(view, { width: fitted.width, x: rect.x + rect.width - fitted.width, y: rect.y });
}
