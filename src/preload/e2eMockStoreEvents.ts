export type E2eMockListener<T> = (value: T) => void;

export interface E2eMockListenerChannel<T> {
  emit(value: T): void;
  subscribe(callback: E2eMockListener<T>): () => void;
  subscribe(callback: E2eMockListener<T>, initialValue: T): () => void;
}

export function createE2eMockListenerChannel<T>(): E2eMockListenerChannel<T> {
  const listeners = new Set<E2eMockListener<T>>();

  function subscribe(callback: E2eMockListener<T>): () => void;
  function subscribe(callback: E2eMockListener<T>, initialValue: T): () => void;
  function subscribe(callback: E2eMockListener<T>, initialValue?: T): () => void {
    listeners.add(callback);
    if (arguments.length > 1) {
      callback(initialValue as T);
    }
    return () => {
      listeners.delete(callback);
    };
  }

  return {
    emit(value) {
      for (const listener of listeners) {
        listener(value);
      }
    },
    subscribe,
  };
}
