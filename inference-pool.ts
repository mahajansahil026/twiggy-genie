// Hand a slot directly to the oldest waiting request. A timeout removes
// only that waiter. Nothing here holds model inputs or customer state.
export class InferencePool {
  private active = 0;
  private waiting = new Set<() => void>();
  private queued = 0;
  private refused = 0;
  constructor(
    private slots = 4,
    private capacity = 12,
    private maxWait = 4000,
  ) {}
  stats() {
    return {
      active: this.active,
      waiting: this.waiting.size,
      queued: this.queued,
      refused: this.refused,
    };
  }
  async acquire(): Promise<(() => void) | undefined> {
    if (this.active < this.slots) this.active++;
    else {
      if (this.waiting.size >= this.capacity) {
        this.refused++;
        return;
      }
      this.queued++;
      const admitted = await new Promise<boolean>((resolve) => {
        const wake = () => {
          clearTimeout(timer);
          resolve(true);
        };
        const timer = setTimeout(() => {
          this.waiting.delete(wake);
          resolve(false);
        }, this.maxWait);
        this.waiting.add(wake);
      });
      if (!admitted) {
        this.refused++;
        return;
      }
    }
    let held = true;
    return () => {
      if (!held) return;
      held = false;
      const next = this.waiting.values().next().value;
      if (next) {
        this.waiting.delete(next);
        next();
      } else this.active--;
    };
  }
}
export const encoderPool = new InferencePool();
export const decoderPool = new InferencePool();
