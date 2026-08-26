import type { BuckyApi } from "../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../shared/types.js";
import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import { useRef } from "react";

interface DiagnosticsActionsOptions {
  api: Pick<BuckyApi, "setVerboseLogging">;
  applyVerboseLoggingSnapshot(next: RendererSnapshot): void;
}

export interface DiagnosticsActions {
  setVerboseLogging(enabled: boolean): Promise<string | undefined>;
}

export function useDiagnosticsActions({
  api,
  applyVerboseLoggingSnapshot,
}: DiagnosticsActionsOptions): DiagnosticsActions {
  const pendingRef = useRef(false);

  async function setVerboseLogging(enabled: boolean): Promise<string | undefined> {
    if (pendingRef.current) {
      return undefined;
    }
    pendingRef.current = true;
    try {
      const next = await api.setVerboseLogging(enabled);
      applyVerboseLoggingSnapshot(next);
    } catch (error) {
      return `Verbose logging update failed: ${userActionErrorMessage(error)}`;
    } finally {
      pendingRef.current = false;
    }
    return undefined;
  }

  return { setVerboseLogging };
}
