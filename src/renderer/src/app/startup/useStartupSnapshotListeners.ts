import { useEffect, useLayoutEffect, useRef } from "react";
import type { RendererSnapshot, TransferItem } from "../../../../shared/types.js";
import type { ReportsUpdater, StartupSnapshotApi } from "./startupSnapshotTypes.js";

interface StartupSnapshotEffectInputs {
  api: StartupSnapshotApi;
  applySnapshot(next: RendererSnapshot): void;
  isAppMounted(): boolean;
  setReports(update: ReportsUpdater): void;
  setTransfers(update: TransferItem[]): void;
}

interface StartupSnapshotListenerOptions extends StartupSnapshotEffectInputs {
  invalidateStartupSnapshotRequest(): void;
  loadInitialSnapshot(): Promise<void>;
}

export function useStartupSnapshotListeners({
  api,
  applySnapshot,
  invalidateStartupSnapshotRequest,
  isAppMounted,
  loadInitialSnapshot,
  setReports,
  setTransfers,
}: StartupSnapshotListenerOptions): void {
  const effectInputsRef = useRef<StartupSnapshotEffectInputs>({
    api,
    applySnapshot,
    isAppMounted,
    setReports,
    setTransfers,
  });
  const invalidateStartupSnapshotRequestRef = useRef<(() => void) | undefined>(undefined);
  const lifecycleGenerationRef = useRef(0);
  const loadInitialSnapshotRef = useRef<(() => Promise<void>) | undefined>(undefined);

  useLayoutEffect(() => {
    effectInputsRef.current = {
      api,
      applySnapshot,
      isAppMounted,
      setReports,
      setTransfers,
    };
    invalidateStartupSnapshotRequestRef.current = invalidateStartupSnapshotRequest;
    loadInitialSnapshotRef.current = loadInitialSnapshot;
  });

  useEffect(() => {
    const lifecycleGeneration = lifecycleGenerationRef.current;
    void loadInitialSnapshotRef.current?.();
    const effectApi = effectInputsRef.current.api;
    const isCurrentEffectLifecycle = () =>
      effectInputsRef.current.isAppMounted() &&
      lifecycleGenerationRef.current === lifecycleGeneration;
    const unsubscribeTransfers = effectApi.onTransfersChanged((items) => {
      if (isCurrentEffectLifecycle()) {
        effectInputsRef.current.setTransfers(items);
      }
    });
    const unsubscribeReports = effectApi.onReportsChanged((items) => {
      if (isCurrentEffectLifecycle()) {
        effectInputsRef.current.setReports(items);
      }
    });
    const unsubscribeSnapshot = effectApi.onSnapshotChanged((next) => {
      if (isCurrentEffectLifecycle()) {
        effectInputsRef.current.applySnapshot(next);
      }
    });
    return () => {
      lifecycleGenerationRef.current += 1;
      invalidateStartupSnapshotRequestRef.current?.();
      unsubscribeTransfers();
      unsubscribeReports();
      unsubscribeSnapshot();
    };
  }, []);
}
