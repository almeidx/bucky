export interface TrackedIpcCancellableRequest {
  readonly abortSignal: AbortSignal | undefined;
  complete(): void;
}

export interface IpcCancellableRequestRegistry {
  start(requestId: string | undefined): TrackedIpcCancellableRequest;
  cancel(requestId: string): void;
}

export function createIpcCancellableRequestRegistry(): IpcCancellableRequestRegistry {
  const controllers = new Map<string, AbortController>();

  return {
    start(requestId) {
      if (!requestId) {
        return {
          abortSignal: undefined,
          complete: () => undefined,
        };
      }

      const controller = new AbortController();
      controllers.set(requestId, controller);
      return {
        abortSignal: controller.signal,
        complete: () => {
          if (controllers.get(requestId) === controller) {
            controllers.delete(requestId);
          }
        },
      };
    },
    cancel(requestId) {
      controllers.get(requestId)?.abort();
      controllers.delete(requestId);
    },
  };
}
