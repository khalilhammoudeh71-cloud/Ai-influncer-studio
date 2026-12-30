import { useCallback, useMemo, useEffect, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  Video,
  VideoOff,
  Expand,
  Shrink,
  Mic,
  MicOff,
  PhoneOff,
  VolumeX,
  LoaderCircle,
  Scaling,
  Plus,
  Minus,
} from 'lucide-react';
import type { IdentityPersona } from '../../../shared/personaIdentitySet';
import { callPortraits } from './portraits';
import { portraitKey } from '../../utils/avatarPortrait';
import { easePose, quiet } from './motion';
import { accountLocalStorage } from '../../utils/accountStorage';
import { fitWindow, resizeWindow, type Layout } from './windowSize';
import { ReplyMeter, type ReplyAudio } from './replyAudio';
import './CallAvatar.css';

const widthKey = 'talking-avatar-width';
function priorSize() {
  try {
    const width = Number(accountLocalStorage.getItem(widthKey));
    if (Number.isFinite(width) && width > 0) return { width };
  } catch {
    /* Storage can be disabled. */
  }
}

type Props = {
  speaking?: boolean;
  persona?: IdentityPersona & { name: string; id: string };
  agent?: boolean;
  output: () => ReplyAudio | undefined;
  muted: boolean;
  onMute?: () => void;
  onEnd: () => void;
  onInterrupt?: () => void;
};

function viewport() {
  const v = window.visualViewport;
  return {
    width: v?.width ?? innerWidth,
    height: v?.height ?? innerHeight,
    x: v?.offsetLeft ?? 0,
    y: v?.offsetTop ?? 0,
  };
}

export function CallAvatar(props: Props) {
  const [open, show] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const hide = useCallback(() => {
    show(false);
    trigger.current?.focus({ preventScroll: true });
  }, []);
  const persona = props.persona?.id === 'empty' ? undefined : props.persona;
  const images = useMemo(
    () => (open ? callPortraits(persona, props.agent) : []),
    [open, persona, props.agent],
  );
  const key = useMemo(() => JSON.stringify([persona?.id, images.map(portraitKey)]), [persona?.id, images]);
  const name = props.agent ? 'Super Agent' : persona?.name || 'Persona';
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="avatar-toggle"
        aria-pressed={open}
        onClick={() => show(!open)}
        title="Animate the reference photo with reply audio. Your camera stays off."
      >
        {open ? <VideoOff size={16} /> : <Video size={16} />}
        {open ? 'Hide avatar' : 'Show avatar'}
      </button>
      {open &&
        createPortal(
          <AvatarWindow key={key} {...props} images={images} name={name} hide={hide} />,
          document.body,
        )}
    </>
  );
}

function AvatarWindow({
  name,
  images,
  hide,
  output,
  onEnd,
  onMute,
  onInterrupt,
  speaking,
  muted,
}: Props & {
  name: string;
  images: string[];
  hide: () => void;
}) {
  const [full, expand] = useState(false);
  const [view, resize] = useState(viewport);
  const [layout, set] = useState<Partial<Layout> | undefined>(priorSize);
  useEffect(() => {
    if (!layout?.width) return;
    const width = layout.width;
    const save = window.setTimeout(() => {
      try {
        accountLocalStorage.setItem(widthKey, String(width));
      } catch {
        /* Use in-memory size only. */
      }
    }, 120);
    return () => clearTimeout(save);
  }, [layout?.width]);
  const rect = fitWindow(view, layout);
  const [error, warn] = useState('');
  const [ready, setReady] = useState(false);
  const [attempt, retry] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const latest = useRef(output);
  latest.current = output;
  const drag = useRef<{ id: number; x: number; y: number; initial: Layout; resize: boolean } | undefined>(
    undefined,
  );
  useEffect(() => {
    const fit = () => resize(viewport());
    window.addEventListener('resize', fit);
    window.visualViewport?.addEventListener('resize', fit);
    window.visualViewport?.addEventListener('scroll', fit);
    close.current?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener('resize', fit);
      window.visualViewport?.removeEventListener('resize', fit);
      window.visualViewport?.removeEventListener('scroll', fit);
    };
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        e.preventDefault();
        if (full) expand(false);
        else hide();
      }
      if (full && e.key === 'Tab') {
        const buttons = Array.from(
          panel.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [],
        );
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        e.preventDefault();
        e.stopImmediatePropagation();
        buttons[(index + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
      }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [full, hide]);

  useEffect(() => {
    if (!images.length) {
      warn('Add a front-facing persona reference to show an avatar.');
      return;
    }
    const controller = new AbortController(),
      signal = controller.signal;
    const target = canvas.current!;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let rig: Awaited<ReturnType<typeof import('./portrait').createPortrait>> | undefined;
    let meter: ReplyMeter | undefined;
    let frame = 0,
      last = 0,
      pose = quiet;
    function fail(message: string) {
      meter?.close();
      warn(message);
    }
    function render(time: number) {
      if (signal.aborted || !rig || !meter) return;
      const ms = Math.min(100, time - last);
      if (ms >= 1000 / 35) {
        last = time;
        try {
          const next = meter.read(latest.current(), ms);
          pose = easePose(pose, next, ms);
          rig.frame(pose, time / 1000, reduced.matches);
        } catch {
          fail('Couldn’t follow the call audio in this browser. Voice is still on.');
          return;
        }
      }
      frame = requestAnimationFrame(render);
    }
    async function start() {
      meter = new ReplyMeter();
      const { createPortrait } = await import('./portrait');
      let message = 'Use a clear photo with one face.';
      for (const image of images) {
        signal.throwIfAborted();
        try {
          rig = await createPortrait(target, image, signal);
          if (signal.aborted) {
            rig.close();
            return;
          }
          setReady(true);
          frame = requestAnimationFrame(render);
          return;
        } catch (error) {
          if (error instanceof Error) message = error.message;
        }
      }
      if (!signal.aborted) fail(message);
    }
    void start().catch(() => {
      if (!signal.aborted) fail('Couldn’t load the talking avatar. Voice is still on.');
    });
    return () => {
      controller.abort();
      cancelAnimationFrame(frame);
      meter?.close();
      rig?.close();
    };
  }, [attempt]);

  function begin(e: PointerEvent<HTMLDivElement>) {
    if (full || !e.isPrimary || e.button !== 0 || (e.target as Element).closest('button')) return;
    drag.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      initial: rect,
      resize: !!(e.target as Element).closest('[role=slider]'),
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x,
      dy = e.clientY - d.y;
    const { x, y, width } = d.initial;
    if (d.resize) {
      const delta = Math.abs(dx) > Math.abs(dy) * 0.6 ? -dx : dy * 0.6;
      set(resizeWindow(view, d.initial, width + delta));
    } else set(fitWindow(view, { x: x + dx, y: y + dy, width }));
  }
  const adjust = (delta: number) => set(resizeWindow(view, rect, rect.width + delta));
  const step = Math.max(1, Math.round((rect.max - rect.min) / 6));
  const size = full
    ? { left: view.x, top: view.y, width: view.width, height: view.height }
    : { left: view.x + rect.x, top: view.y + rect.y, width: rect.width, height: rect.height };
  const mic = muted ? 'Unmute microphone' : 'Mute microphone';
  const mode = full ? 'Return to floating window' : 'Expand avatar';
  return (
    <div
      ref={panel}
      className={'call-avatar' + (full ? ' is-full' : '')}
      style={size}
      role={full ? 'dialog' : 'region'}
      aria-modal={full || undefined}
      aria-label={name + ' talking avatar'}
      onPointerDown={begin}
      onPointerMove={move}
      onLostPointerCapture={() => (drag.current = undefined)}
    >
      <canvas
        ref={canvas}
        key={attempt}
        width={800}
        height={1000}
        aria-hidden="true"
        hidden={!ready || !!error}
      />
      <div className="avatar-top">
        <button type="button" aria-label={mode} title={mode} onClick={() => expand((v) => !v)}>
          {full ? <Shrink /> : <Expand />}
        </button>
        {!full && rect.max > rect.min && (
          <div className="avatar-size">
            <button
              type="button"
              onClick={() => adjust(-step)}
              disabled={rect.width <= rect.min}
              aria-label="Make avatar smaller"
              title="Smaller"
            >
              <Minus />
            </button>
            <button
              type="button"
              onClick={() => adjust(step)}
              disabled={rect.width >= rect.max}
              aria-label="Make avatar larger"
              title="Larger"
            >
              <Plus />
            </button>
          </div>
        )}
        <button
          type="button"
          ref={close}
          aria-label="Return to voice only"
          title="Return to voice only"
          onClick={hide}
        >
          <VideoOff />
        </button>
      </div>
      {(!ready || error) && (
        <div className="avatar-wait" role="status">
          {error ? (
            <>
              {error}
              {!!images.length && (
                <button
                  type="button"
                  onClick={() => {
                    warn('');
                    setReady(false);
                    retry((v) => v + 1);
                  }}
                >
                  Try again
                </button>
              )}
            </>
          ) : (
            <>
              <LoaderCircle className="animate-spin" />
              Preparing avatar…
            </>
          )}
        </div>
      )}
      <div className="avatar-controls">
        {onInterrupt && (
          <button
            type="button"
            disabled={!speaking}
            title="Stop this reply"
            aria-label="Stop this reply"
            onClick={onInterrupt}
          >
            <VolumeX />
          </button>
        )}
        {onMute && (
          <button type="button" aria-pressed={muted} title={mic} aria-label={mic} onClick={onMute}>
            {muted ? <MicOff /> : <Mic />}
          </button>
        )}
        <button type="button" className="avatar-end" title="End call" aria-label="Hang up" onClick={onEnd}>
          <PhoneOff />
        </button>
      </div>
      {!full && (
        <span
          className="avatar-grip"
          tabIndex={0}
          role="slider"
          aria-label="Resize avatar"
          title="Drag to resize or use the arrow keys"
          aria-valuemin={rect.min}
          aria-valuemax={rect.max}
          aria-valuenow={Math.round(rect.width)}
          onKeyDown={(e) => {
            const d = (
              {
                ArrowRight: 20,
                ArrowUp: 20,
                ArrowLeft: -20,
                ArrowDown: -20,
                Home: -rect.max,
                End: rect.max,
              } as Record<string, number>
            )[e.key];
            if (!d) return;
            e.preventDefault();
            adjust(d);
          }}
        >
          <Scaling size={14} />
        </span>
      )}
    </div>
  );
}
