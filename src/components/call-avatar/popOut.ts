import { AvatarClock, type Display } from './avatarClock';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import style from './CallAvatar.css?inline';

type PictureAPI = { requestWindow(size: { width: number; height: number }): Promise<Window> };
type WebkitVideo = HTMLVideoElement & {
  webkitPresentationMode?: string;
  webkitSetPresentationMode?: (mode: string) => void;
};

export function usePopOut(name: string) {
  const [host] = useState(() => document.createElement('div'));
  const [clock] = useState(() => new AvatarClock());
  const [display, setDisplay] = useState<Display>();
  const [message, setMessage] = useState('');
  const exit = useRef<(() => void) | undefined>(undefined);
  const active = useRef(false);
  const pending = useRef(false);

  useLayoutEffect(() => {
    active.current = true;
    document.body.append(host);
    return () => {
      active.current = false;
      exit.current?.();
      host.remove();
    };
  }, [host]);
  function move(next: Display) {
    clock.move(next);
    if (active.current) setDisplay(next);
  }
  async function open(canvas: HTMLCanvasElement | HTMLVideoElement, width: number, height: number) {
    if (pending.current || exit.current) return;
    pending.current = true;
    setMessage('');
    const api = (window as Window & { documentPictureInPicture?: PictureAPI }).documentPictureInPicture;
    try {
      if (api && window === window.top) {
        const win = await api.requestWindow({ width: Math.round(width), height: Math.round(height) });
        if (!active.current) {
          win.close();
          return;
        }
        const restore = () => {
          if (exit.current !== restore) return;
          exit.current = undefined;
          win.removeEventListener('pagehide', restore);
          if (active.current) document.body.append(host);
          move(undefined);
          if (!win.closed) win.close();
        };
        exit.current = restore;
        win.addEventListener('pagehide', restore);
        win.document.title = name + ' · Studio call';
        const sheet = win.document.createElement('style');
        sheet.textContent =
          'body{margin:0;background:black;font:14px system-ui;color:white} button{border:none;font:inherit;padding:0} *{box-sizing:border-box} ' +
          style;
        win.document.head.append(sheet);
        win.document.body.append(host);
        move(win);
        return;
      }
      // A video-only PiP window gets a silent copy of the rendered canvas.
      // The live call keeps its original speaker, microphone and controls.
      const video: WebkitVideo = document.createElement('video');
      const standard =
        document.pictureInPictureEnabled && typeof video.requestPictureInPicture === 'function';
      const track =
        'srcObject' in canvas ? (canvas.srcObject as MediaStream | null)?.getVideoTracks()[0] : undefined;
      if ((!track && !('captureStream' in canvas)) || (!standard && !video.webkitSetPresentationMode)) {
        setMessage('Picture-in-picture is unavailable here. Try Studio in desktop Chrome.');
        return;
      }
      const stream = track
        ? new MediaStream([track.clone()])
        : (canvas as HTMLCanvasElement).captureStream(30);
      const onMode = () => {
        if (video.webkitPresentationMode === 'inline') restore();
      };
      const restore = () => {
        if (exit.current !== restore) return;
        exit.current = undefined;
        video.removeEventListener('leavepictureinpicture', restore);
        video.removeEventListener('webkitpresentationmodechanged', onMode);
        if (document.pictureInPictureElement === video)
          void document.exitPictureInPicture().catch(() => {});
        else if (video.webkitPresentationMode === 'picture-in-picture')
          video.webkitSetPresentationMode?.('inline');
        video.pause();
        video.srcObject = null;
        stream.getTracks().forEach((t) => t.stop());
        video.remove();
        move(undefined);
      };
      exit.current = restore;
      video.muted = true;
      video.playsInline = true;
      video.style.cssText = 'position:fixed;left:-20px;width:1px;height:1px;pointer-events:none';
      video.srcObject = stream;
      document.body.append(video);
      video.addEventListener('leavepictureinpicture', restore);
      video.addEventListener('webkitpresentationmodechanged', onMode);
      await video.play();
      if (!active.current || exit.current !== restore) return;
      if (standard) await video.requestPictureInPicture();
      else video.webkitSetPresentationMode!('picture-in-picture');
      if (active.current && exit.current === restore) move('video');
    } catch {
      exit.current?.();
      if (active.current)
        setMessage(
          'Couldn’t pop out the avatar. Check picture-in-picture permissions or try desktop Chrome.',
        );
    } finally {
      pending.current = false;
    }
  }
  const restore = useCallback(() => exit.current?.(), []);
  return { host, clock, display, open, restore, message, dismiss: () => setMessage('') };
}
