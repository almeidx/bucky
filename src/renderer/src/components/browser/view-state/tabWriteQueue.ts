export interface TabWriteQueue {
  enqueue<T>(write: () => Promise<T>): Promise<T>;
}

// Persisted tab writes run one at a time in request order, and each write reads
// the tab when it starts rather than when it was requested. A selection write
// that queued behind a prefix navigation therefore sees the new prefix and can
// stand down instead of sending the old one back to the main process.
export function createTabWriteQueue(): TabWriteQueue {
  let tail: Promise<unknown> = Promise.resolve();
  return {
    enqueue(write) {
      const result = tail.then(write);
      tail = result.catch(() => undefined);
      return result;
    },
  };
}
