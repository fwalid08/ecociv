export class GameLoop {
  private raf = 0;
  private timer: number | null = null;
  private last = 0;
  private running = false;
  private slowMode = false;
  readonly frame: (dt: number) => void;

  constructor(frame: (dt: number) => void) {
    this.frame = frame;
  }

  setSoftwareGl(enabled: boolean): void {
    this.slowMode = enabled;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const scheduleNext = () => {
      if (!this.running) return;
      if (this.slowMode) {
        this.timer = window.setTimeout(() => {
          this.raf = requestAnimationFrame(loop);
        }, 120);
      } else {
        this.raf = requestAnimationFrame(loop);
      }
    };
    const loop = (now: number) => {
      if (!this.running) return;
      const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
      this.last = now;
      this.frame(dt);
      scheduleNext();
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
