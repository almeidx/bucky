import type { BuckyApi } from "../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../shared/types.js";
import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";

interface DiagnosticsActionsOptions {
  api: Pick<BuckyApi, "setVerboseLogging">;
  applyVerboseLoggingSnapshot(next: RendererSnapshot): void;
  setObjectPage(update: ObjectPageUpdater): void;
}

export interface DiagnosticsActions {
  setVerboseLogging(enabled: boolean): Promise<void>;
}

export function useDiagnosticsActions({
  api,
  applyVerboseLoggingSnapshot,
  setObjectPage,
}: DiagnosticsActionsOptions): DiagnosticsActions {
  async function setVerboseLogging(enabled: boolean): Promise<void> {
    try {
      const next = await api.setVerboseLogging(enabled);
      applyVerboseLoggingSnapshot(next);
    } catch (error) {
      setObjectPage((current) => ({
        ...current,
        status: `Verbose logging update failed: ${userActionErrorMessage(error)}`,
      }));
    }
  }

  return { setVerboseLogging };
}
