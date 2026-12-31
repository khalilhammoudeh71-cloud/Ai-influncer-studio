export type Display = Window | 'video' | undefined;

// Each document has its own animation clock. A frame queued on the minimized
// opener can stay pending indefinitely. Transfer the callback with the avatar.
export class AvatarClock {
  constructor(private opener: Window = window) {}
  private cancel?: () => void;
  private tick?: (time: number) => void;
  private display?: Display;

  start(tick: (time: number) => void) {
    this.tick = tick;
    this.queue();
  }
  move(display: Display) {
    this.display = display;
    this.queue();
  }
  stop() {
    this.tick = undefined;
    this.cancel?.();
    this.cancel = undefined;
  }
  private queue() {
    this.cancel?.();
    if (!this.tick) return;
    const step = () => {
      this.cancel = undefined;
      this.tick?.(performance.now());
      this.queue();
    };
    if (this.display === 'video') {
      const timer = this.opener.setTimeout(step, 33);
      this.cancel = () => this.opener.clearTimeout(timer);
    } else {
      const host = this.display && !this.display.closed ? this.display : this.opener;
      const frame = host.requestAnimationFrame(step);
      this.cancel = () => host.cancelAnimationFrame(frame);
    }
  }
}
