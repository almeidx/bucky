import type { RendererSnapshot } from "../shared/types.js";

export const E2E_STARTUP_RECOVERY_EVENT = "bucky:e2e:startup-recovery";

export function createE2eMockStartupSnapshot(
  currentSnapshot: () => RendererSnapshot,
): () => Promise<RendererSnapshot> {
  const failOnce = process.env.BUCKY_E2E_STARTUP_FAILURE_ONCE === "1";
  let failed = false;
  let recovered = false;

  return async () => {
    if (!failOnce || recovered) {
      return currentSnapshot();
    }
    if (!failed) {
      failed = true;
      throw new Error("The saved application state could not be read from disk.");
    }
    await waitForStartupRecoverySignal();
    recovered = true;
    return currentSnapshot();
  };
}

function waitForStartupRecoverySignal(): Promise<void> {
  return new Promise((resolve) => {
    document.addEventListener(E2E_STARTUP_RECOVERY_EVENT, () => resolve(), { once: true });
  });
}
