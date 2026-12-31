import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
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
  Maximize,
  Minimize,
  Plus,
  Minus,
  PictureInPicture2,
  ArrowUpLeft,
} from 'lucide-react';
import { callPhoto, type CallFace } from './portraits';
import type { CallVideo } from './useCallVideo';
import { videoDisclosure } from './CallButtons';
import { clamp } from './motion';
import { accountLocalStorage } from '../../utils/accountStorage';
import { fitWindow, resizeWindow, type Layout } from './windowSize';
import { type ReplyAudio } from './replyAudio';
import { useLiveVideo } from './useLiveVideo';
import { usePopOut } from './popOut';
import { AvatarStage } from './AvatarStage';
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
  callVideo: CallVideo;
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
  const { enabled: open, select } = props.callVideo;
  const trigger = useRef<HTMLButtonElement>(null);
  const hide = useCallback(() => {
    select(false);
    trigger.current?.focus({ preventScroll: true });
  }, [select]);
  const name = props.agent ? 'Super Agent' : props.persona?.name || 'Persona';
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="avatar-toggle"
        aria-pressed={open}
        onClick={() => open ? hide() : select(true)}
        title={open ? 'Continue with voice only' : videoDisclosure}
      >
        {open ? <VideoOff size={16} /> : <Video size={16} />}
        {open ? 'Stop video' : 'Start video'}
      </button>
      {open && <AvatarWindow key={props.persona?.id} {...props} name={name} hide={hide} />}
    </>
  );
}

function AvatarWindow({
  name,
  persona,
  agent,
  callVideo,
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
  hide: () => void;
}) {
  const { host, clock, display, open: popOut, restore, message, dismiss } = usePopOut(name);
  const detached = display && display !== 'video' ? display : undefined;
  const [full, expand] = useState(false);
  const [bounds, resize] = useState(viewport);
  const [fullscreen, setFullscreen] = useState(false);
  const [screenNotice, setScreenNotice] = useState('');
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
  // Keep the same reference for this call, including signed URL refreshes.
  const [image] = useState(() => callPhoto(persona, agent));
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const latest = useRef(output);
  latest.current = output;
  const { session, video, photo, live, playing, failure, retry, autoDelay } =
    useLiveVideo(latest, image, clock, callVideo.settle, callVideo.preparation, callVideo.reactions);
  const photoAspect = photo && photo.width / photo.height;
  const view = { ...bounds, photoAspect };
  const rect = fitWindow(view, layout);
  useEffect(() => {
    const changed = () => {
      setFullscreen(document.fullscreenElement === panel.current);
      resize(viewport());
    };
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, []);
  useEffect(() => {
    if (!screenNotice) return;
    const timer = window.setTimeout(() => setScreenNotice(''), 4600);
    return () => clearTimeout(timer);
  }, [screenNotice]);
  async function screen() {
    const el = panel.current;
    if (!el) return;
    expand(true);
    setScreenNotice('');
    try {
      if (document.fullscreenElement === el) await document.exitFullscreen();
      else await el.requestFullscreen();
    } catch {
      setScreenNotice('This browser limits full screen to the current window. Use Fill to cover it.');
    }
  }
  useEffect(() => {
    if (failure && display === 'video') restore();
  }, [failure, display, restore]);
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
        if (owner.document.fullscreenElement === panel.current) void owner.document.exitFullscreen();
        else if (display) restore();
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
  // Allow room for a recovery message without changing the saved window size.
  const promptWidth = Math.min(view.width - 16, Math.max(288, rect.width));
  const promptHeight = Math.min(view.height - 16, Math.max(410, rect.height));
  const size = detached || fullscreen
    ? { left: 0, top: 0, width: '100%', height: '100%' }
    : full
      ? { left: view.x, top: view.y, width: view.width, height: view.height }
      : failure ? {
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
      <AvatarStage video={video} photo={photo} failed={!!failure} expanded={full || !!detached} live={live} />
      <div className="avatar-top">
        {fullscreen ? null : detached ? (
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
        {!detached && full && <button type="button" className="avatar-pop avatar-fullscreen" onClick={() => void screen()}
          aria-label={fullscreen ? 'Exit full screen' : 'Full screen'} title={fullscreen ? 'Exit full screen' : 'Full screen'}>
          {fullscreen ? <Minimize/> : <Maximize/>}<span>{fullscreen ? 'Exit full screen' : 'Full screen'}</span>
        </button>}
        {!fullscreen && <button
          type="button"
          className="avatar-pop"
          disabled={!display && !live}
          aria-label={display ? 'Return avatar to Studio' : 'Pop out avatar'}
          title={display ? 'Return avatar to Studio' : 'Keep the avatar visible when you minimize Studio'}
          onClick={() => {
            if (display) restore();
            else if (live && video.current) {
              expand(false);
              const delayed = panel.current?.querySelector<HTMLCanvasElement>('[data-delayed-picture]');
              const picture = delayed ?? video.current;
              void popOut(picture, rect.width, rect.height);
            }
          }}
        >
          {display ? <ArrowUpLeft /> : <PictureInPicture2 />}
          <span>{display ? 'Return' : 'Pop out'}</span>
        </button>}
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
      {!message && !live && (
        <div className="avatar-wait avatar-message" role="status">
          {failure ? <>
            {failure} Your voice call is still open.
            {image && <button type="button" onClick={retry}>Retry video</button>}
            <button type="button" onClick={hide}>Voice only</button>
          </> : <>
            <LoaderCircle className="animate-spin" />
            Connecting video…
          </>}
        </div>
      )}
      {message && (
        <div className="avatar-wait avatar-message" role="status">
          {message}
          <button type="button" onClick={dismiss}>
            OK
          </button>
        </div>
      )}
      {live && !message && <VoiceDelayControl floating autoDelay={autoDelay} />}
      {screenNotice && <div className="avatar-call-status" role="status">{screenNotice}</div>}
      {live && !message && !screenNotice && callStatus && (
        <div className="avatar-call-status" role="status">{callStatus}</div>
      )}
      <div className="avatar-controls">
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
