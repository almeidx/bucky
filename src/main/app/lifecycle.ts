export interface MainWindowLike {
  isMinimized(): boolean;
  isVisible?(): boolean;
  restore(): void;
  show?(): void;
  focus(): void;
}

export interface SingleInstanceAppLike {
  requestSingleInstanceLock(): boolean;
  quit(): void;
  on(event: "second-instance", listener: () => void): void;
}

export interface ShutdownQueueLike {
  shutdown(): Promise<void>;
}

export interface BeforeQuitEventLike {
  preventDefault(): void;
}

export function installSingleInstanceGuard(input: {
  app: SingleInstanceAppLike;
  getMainWindow(): MainWindowLike | undefined;
  boot(): Promise<void> | void;
}): boolean {
  const hasSingleInstanceLock = input.app.requestSingleInstanceLock();
  if (!hasSingleInstanceLock) {
    input.app.quit();
    return false;
  }
  input.app.on("second-instance", () => {
    const mainWindow = input.getMainWindow();
    if (!mainWindow) {
      return;
    }
    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    } else if (mainWindow.isVisible?.() === false) {
      mainWindow.show?.();
    }
    mainWindow.focus();
  });
  void input.boot();
  return true;
}

export interface BootFailureDialogLike {
  showErrorBox(title: string, content: string): void;
}

export function createGuardedBoot(input: {
  boot(): Promise<void>;
  dialog: BootFailureDialogLike;
  quit(): void;
}): { run(): Promise<void>; hasCompleted(): boolean } {
  let inFlight: Promise<void> | undefined;
  let completed = false;
  return {
    run: async () => {
      if (completed) {
        return;
      }
      if (!inFlight) {
        inFlight = Promise.resolve()
          .then(() => input.boot())
          .then(
            () => {
              completed = true;
            },
            (error) => {
              inFlight = undefined;
              try {
                input.dialog.showErrorBox(
                  "Bucky failed to start",
                  error instanceof Error ? error.message : String(error),
                );
              } finally {
                input.quit();
              }
            },
          );
      }
      return inFlight;
    },
    hasCompleted: () => completed,
  };
}

export function createBeforeQuitHandler(input: {
  getQueue(): ShutdownQueueLike | undefined;
  cleanupTemp?(): Promise<void>;
  quit(): void;
}): (event: BeforeQuitEventLike) => void {
  let quitting = false;
  return (event) => {
    if (quitting) {
      return;
    }
    quitting = true;
    event.preventDefault();
    void (async () => {
      try {
        await input.getQueue()?.shutdown();
      } catch {
        // Best-effort cleanup must not block a user-requested quit.
      }
      try {
        await input.cleanupTemp?.();
      } catch {
        // Startup also sweeps temp data, so a normal-exit failure is recoverable.
      }
    })().finally(() => input.quit());
  };
}
