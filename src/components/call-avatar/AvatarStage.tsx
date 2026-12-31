import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type RefObject } from 'react';
import { Minus, Plus } from 'lucide-react';
import { clamp } from './motion';
import { stageLayout, type Framing } from './windowSize';

type Props = {
  photo?: HTMLCanvasElement;
  video: RefObject<HTMLVideoElement | null>;
  failed: boolean;
  expanded: boolean;
  live: boolean;
};

// Keep the same player mounted through every resize, zoom or pop-out.
export function AvatarStage({ photo, video, failed, expanded, live }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 1, height: 1 });
  const [zoom, setZoom] = useState<Framing>(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ id: number; x: number; y: number } | undefined>(undefined);
  useLayoutEffect(() => {
    const el = stage.current!;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    // One small in-memory color sample, with no duplicate video or per-frame filter.
    const canvas = backdrop.current;
    if (canvas && photo) canvas.getContext('2d')?.drawImage(photo, 0, 0, canvas.width, canvas.height);
  }, [photo]);
  const { width: w, height: h } = size;
  const frame = photo && w && h ? stageLayout(w, h, photo.width, photo.height, expanded ? zoom : 1, pan) : undefined;
  const movable = expanded && frame && (frame.width > w + .01 || frame.height > h + .01);
  const scale = frame?.magnification ?? 1;
  const change = (value: Framing) => {
    setPan({ x: 0, y: 0 });
    setZoom(value);
  };
  function begin(e: PointerEvent<HTMLDivElement>) {
    if (!movable || !e.isPrimary || e.button !== 0 || !frame) return;
    e.stopPropagation();
    drag.current = {
      id: e.pointerId,
      x: e.clientX - frame.left + (w - frame.width) / 2,
      y: e.clientY - Math.min(0, frame.top),
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  const style = frame ? {
    left: frame.left, top: frame.top, width: frame.width, height: frame.height,
    '--video-width': frame.videoWidth + 'px', '--video-height': frame.videoHeight + 'px',
  } as CSSProperties : undefined;
  return <>
    <div ref={stage} className="avatar-stage" hidden={failed} aria-hidden="true">
      <canvas ref={backdrop} className="avatar-backdrop" width={18} height={18} />
      <div className={'avatar-frame' + (movable ? ' can-pan' : '')} style={style}
        onPointerDown={begin}
        onPointerMove={e => {
          const d = drag.current;
          if (d && d.id === e.pointerId) setPan({ x: e.clientX - d.x, y: e.clientY - d.y });
        }}
        onLostPointerCapture={() => { drag.current = undefined; }}>
        <video ref={video} playsInline disableRemotePlayback />
      </div>
    </div>
    {live && expanded && (
      <div className="avatar-zoom" role="group" aria-label="Video framing">
        <button type="button" disabled={scale <= 1} title="Zoom out" aria-label="Zoom out"
          onClick={() => change(Math.max(1, scale - .25))}><Minus/></button>
        <button type="button" className="avatar-fit" title={zoom === 1 ? 'Fill the screen and drag to reframe' : 'Fit the full photo'}
          onClick={() => change(zoom === 1 ? 'fill' : 1)}>{zoom === 1 ? 'Fill' : 'Fit'}</button>
        <button type="button" disabled={scale >= 4} title="Zoom in" aria-label="Zoom in"
          onClick={() => change(clamp(scale + .25, 1, 4))}><Plus/></button>
      </div>
    )}
  </>;
}
