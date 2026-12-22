/**
 * Pushes order status changes to open SSE connections. One timer for the whole process checks
 * every watched order every couple of seconds and calls the listeners when the status moves.
 * The timer only runs while someone is watching. Correctness never depends on it: status is
 * always recomputed from the clock when read.
 */
import type { Ctx } from "./context";
import { isFinished, presentTracking, trackOrder } from "./orders";

type Tracking = ReturnType<typeof presentTracking>;
type Listener = (tracking: Tracking) => void;

interface Watch {
  userId: string;
  orderId: string;
  lastStatus: string | null;
  listener: Listener;
}

export class OrderWatcher {
  private readonly watches = new Set<Watch>();
  private timer: NodeJS.Timeout | undefined;

  constructor(
    private readonly ctx: Ctx,
    private readonly intervalMs = 2000,
  ) {}

  /** Sends the current status at once, then every change. Returns a function to stop. */
  async watch(userId: string, orderId: string, listener: Listener): Promise<() => void> {
    // Throws NOT_FOUND for someone else's order, before anything is registered.
    const first = await trackOrder(this.ctx, userId, orderId);
    listener(first);
    const watch: Watch = { userId, orderId, lastStatus: first.status, listener };
    if (isFinished(first.status)) return () => {};

    this.watches.add(watch);
    this.timer ??= setInterval(() => void this.tick(), this.intervalMs);
    return () => this.stop(watch);
  }

  private async tick() {
    for (const watch of this.watches) {
      try {
        const tracking = await trackOrder(this.ctx, watch.userId, watch.orderId);
        if (tracking.status === watch.lastStatus) continue;
        watch.lastStatus = tracking.status;
        watch.listener(tracking);
        if (isFinished(tracking.status)) this.stop(watch);
      } catch (error) {
        console.error("Order watcher:", error);
      }
    }
  }

  private stop(watch: Watch) {
    this.watches.delete(watch);
    if (this.watches.size === 0 && this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }
}
