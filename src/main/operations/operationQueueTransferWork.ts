import { connectionConcurrency } from "../../shared/modelDefaults.js";

// Keep one running window and one queued window per producer. The connection
// limiter still shares the actual running slots across all operations.
export const MAX_PENDING_TRANSFER_WORK = connectionConcurrency() * 2;

export class OperationQueueTransferWork {
  private readonly pending = new Set<Promise<void>>();
  private changed?: () => void;
  private failure?: { error: unknown };

  add(task: Promise<void>): void {
    const tracked: Promise<void> = task.then(
      () => this.completed(tracked),
      (error: unknown) => {
        this.failure ??= { error };
        this.completed(tracked);
      },
    );
    this.pending.add(tracked);
  }

  async waitForCapacity(): Promise<void> {
    if (this.pending.size >= MAX_PENDING_TRANSFER_WORK) {
      // A fresh Promise.race for every item would accumulate reactions on a
      // slow transfer. Keep a single waiter instead, independent of file count.
      await new Promise<void>((resolve) => {
        this.changed = resolve;
      });
    }
    if (this.failure) {
      throw this.failure.error;
    }
  }

  async finish(): Promise<void> {
    await this.drain();
    if (this.failure) {
      throw this.failure.error;
    }
  }

  async drain(): Promise<void> {
    await Promise.all(this.pending);
  }

  private completed(task: Promise<void>): void {
    this.pending.delete(task);
    this.changed?.();
    this.changed = undefined;
  }
}
