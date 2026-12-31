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
  PictureInPicture2,
  ArrowUpLeft,
} from 'lucide-react';
import { callPortraits, type CallFace } from './portraits';
import { portraitKey } from '../../utils/avatarPortrait';
import { clamp, easePose, quiet } from './motion';
import { accountLocalStorage } from '../../utils/accountStorage';
import { fitWindow, resizeWindow, type Layout } from './windowSize';
import { ReplyMeter, type ReplyAudio } from './replyAudio';
import { useLiveVideo } from './useLiveVideo';
import { usePopOut } from './popOut';
import { VoiceDelayControl } from './VoiceDelayControl';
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
  persona?: CallFace;
  agent?: boolean;
  callStatus?: React.ReactNode;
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
    // Preserve the chosen reference framing even if another view detects more easily.
    () => (open ? callPortraits(persona, props.agent).slice(0, 1) : []),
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
        title="Choose live video or on-device photo animation. Your camera stays off."
      >
        {open ? <VideoOff size={16} /> : <Video size={16} />}
        {open ? 'Hide avatar' : 'Show avatar'}
      </button>
      {open && <AvatarWindow key={key} {...props} images={images} name={name} hide={hide} />}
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
  callStatus,
}: Props & {
  name: string;
  images: string[];
  hide: () => void;
}) {
  const { host, clock, display, open: popOut, restore, message, dismiss } = usePopOut(name);
  const detached = display && display !== 'video' ? display : undefined;
  const [full, expand] = useState(false);
  const [bounds, resize] = useState(viewport);
  const [photoAspect, setPhotoAspect] = useState<number>();
  const view = { ...bounds, photoAspect };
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
  const [animated, setAnimated] = useState(false);
  const [attempt, retry] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const latest = useRef(output);
  latest.current = output;
  const { source, session, video, live, device, connecting, playing, stop, control, notice, autoDelay, toggleAuto } = useLiveVideo(
    latest,
    display === 'video',
    restore,
  );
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
    const owner = detached ?? window;
    const key = (e: KeyboardEvent) => {
      if (owner.document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        e.preventDefault();
        if (display) restore();
        else if (full) expand(false);
        else hide();
      }
      if (full && e.key === 'Tab') {
        const controls = Array.from(
          panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)') ?? [],
        );
        const index = controls.indexOf(owner.document.activeElement as HTMLElement);
        e.preventDefault();
        e.stopImmediatePropagation();
        controls[(index + (e.shiftKey ? -1 : 1) + controls.length) % controls.length]?.focus();
      }
    };
    owner.addEventListener('keydown', key, true);
    return () => owner.removeEventListener('keydown', key, true);
  }, [full, hide, detached, display, restore]);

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
    let prepareLocal: (() => void) | undefined;
    let last = 0,
      pose = quiet;
    function fail(message: string) {
      clock.stop();
      stop();
      meter?.close();
      warn(message);
    }
    function render(time: number) {
      if (signal.aborted || !meter || (target.hidden && !session.current)) return;
      if (!target.hidden && prepareLocal) {
        prepareLocal();
        prepareLocal = undefined;
      }
      const ms = Math.min(100, time - last);
      if (ms >= 1000 / 64) {
        last = time;
        try {
          const reply = latest.current();
          session.current?.sync(reply);
          const next = meter.read(reply, ms);
          pose = easePose(pose, next, ms);
          if (!target.hidden) rig?.frame(pose, time / 1000, reduced.matches);
        } catch {
          fail('Couldn’t follow the call audio in this browser. Voice is still on.');
          return;
        }
      }
    }
    async function start() {
      meter = new ReplyMeter();
      const { readPortrait, createPortrait } = await import('./portrait');
      signal.throwIfAborted();
      try {
        const reference = await readPortrait(images[0], signal);
        signal.throwIfAborted();
        source.current = { photo: reference.image, meter };
        setPhotoAspect(reference.image.width / reference.image.height);
        // Live video uses the untouched reference. Only build the local
        // mesh after the listener explicitly chooses photo animation.
        prepareLocal = () => {
          void createPortrait(target, reference, signal).then(local => {
            if (signal.aborted) return local.close();
            rig = local;
            setAnimated(true);
          }).catch(error => {
            if (!signal.aborted) fail(error instanceof Error ? error.message : 'Couldn’t animate this photo.');
          });
        };
        setReady(true);
        clock.start(render);
      } catch (error) {
        if (!signal.aborted)
          fail(error instanceof Error ? error.message : 'Use a clear photo with one face.');
      }
    }
    void start().catch(() => {
      if (!signal.aborted) fail('Couldn’t load the talking avatar. Voice is still on.');
    });
    return () => {
      controller.abort();
      source.current = undefined;
      clock.stop();
      meter?.close();
      rig?.close();
    };
  }, [attempt, clock, source, session, stop]);

  function begin(e: PointerEvent<HTMLDivElement>) {
    if (
      full ||
      detached ||
      !e.isPrimary ||
      e.button !== 0 ||
      (e.target as Element).closest('button, .avatar-message, .voice-delay, .avatar-call-status')
    )
      return;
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
      const fromHeight = dy * clamp(photoAspect ?? 0.6, 0.48, 1.85);
      const delta = Math.abs(dx) > Math.abs(fromHeight) ? -dx : fromHeight;
      set(resizeWindow(view, d.initial, width + delta));
    } else set(fitWindow(view, { x: x + dx, y: y + dy, width }));
  }
  const adjust = (delta: number) => set(resizeWindow(view, rect, rect.width + delta));
  const step = Math.max(1, Math.round((rect.max - rect.min) / 6));
  // Give both choices readable labels even at the smallest saved size.
  // The user's saved size is restored as soon as the picker closes.
  const promptWidth = Math.min(view.width - 16, Math.max(288, rect.width));
  const promptHeight = Math.min(view.height - 16, Math.max(410, rect.height));
  const size = detached
    ? { left: 0, top: 0, width: '100%', height: '100%' }
    : full
      ? { left: view.x, top: view.y, width: view.width, height: view.height }
      : notice ? {
        left: view.x + clamp(rect.x + rect.width - promptWidth, 8, view.width - promptWidth - 8),
        top: view.y + clamp(rect.y + (rect.height - promptHeight) / 2, 8, view.height - promptHeight - 8),
        width: promptWidth, height: promptHeight,
      } : { left: view.x + rect.x, top: view.y + rect.y, width: rect.width, height: rect.height };
  const mic = muted ? 'Unmute microphone' : 'Mute microphone';
  const mode = full ? 'Return to floating window' : 'Expand avatar';
  return createPortal(
    <div
      ref={panel}
      className={'call-avatar' + (full || detached ? ' is-full' : '')}
      style={size}
      role={full ? 'dialog' : 'region'}
      aria-modal={full || undefined}
      aria-label={name + ' talking avatar'}
      onPointerDown={begin}
      onPointerMove={move}
      onLostPointerCapture={() => (drag.current = undefined)}
    >
      <video ref={video} aria-hidden="true" playsInline disableRemotePlayback hidden={!live && !connecting} />
      <canvas ref={canvas} key={attempt} aria-hidden="true" hidden={!ready || !!error || !device} />
      <div className="avatar-top">
        {detached ? (
          <span className="avatar-name">{name}</span>
        ) : (
          <button type="button" aria-label={mode} title={mode} onClick={() => expand((v) => !v)}>
            {full ? <Shrink /> : <Expand />}
          </button>
        )}
        {!detached && !full && rect.max > rect.min && (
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
          className="avatar-pop"
          disabled={!display && (!ready || !!error || !!notice || (!live && !animated))}
          aria-label={display ? 'Return avatar to Studio' : 'Pop out avatar'}
          title={display ? 'Return avatar to Studio' : 'Keep the avatar visible when you minimize Studio'}
          onClick={() => {
            if (display) restore();
            else if (canvas.current) {
              expand(false);
              const delayed = panel.current?.querySelector<HTMLCanvasElement>('[data-delayed-picture]');
              const picture = live && video.current ? delayed ?? video.current : canvas.current;
              void popOut(picture, rect.width, rect.height);
            }
          }}
        >
          {display ? <ArrowUpLeft /> : <PictureInPicture2 />}
          <span>{display ? 'Return' : 'Pop out'}</span>
        </button>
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
      {!message && ready && !error && notice}
      {ready && !error && device && !notice && !message && !animated && (
        <div className="avatar-wait avatar-message" role="status">Preparing photo animation…</div>
      )}
      {ready && !error && !notice && !message && (live || animated) && (
        <span className="avatar-mode" data-live={live}>{live ? 'Live video' : 'Photo animation'}</span>
      )}
      {message && (
        <div className="avatar-wait avatar-message" role="status">
          {message}
          <button type="button" onClick={dismiss}>
            OK
          </button>
        </div>
      )}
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
                    setAnimated(false);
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
      {live && !notice && !message && <VoiceDelayControl floating autoDelay={autoDelay} toggleAuto={toggleAuto} />}
      {ready && !error && !notice && !message && callStatus && (
        <div className="avatar-call-status" role="status">{callStatus}</div>
      )}
      <div className="avatar-controls">
        {ready && !error && control}
        {onInterrupt && (
          <button
            type="button"
            disabled={!speaking && !playing}
            title="Stop this reply"
            aria-label="Stop this reply"
            onClick={() => {
              session.current?.interrupt();
              if (speaking) onInterrupt();
            }}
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
      {!full && !detached && (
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
    </div>,
    host,
  );
}
