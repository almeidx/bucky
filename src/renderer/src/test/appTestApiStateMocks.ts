import { vi } from "vitest";
import type { BuckyApi } from "../../../preload/api.js";
import type { AppTestApiContext } from "./appTestApiContext.js";

export function makeStateApiMocks(
  context: AppTestApiContext,
): Pick<
  BuckyApi,
  | "setDownloadPreferences"
  | "setRowSoftCeiling"
  | "setVerboseLogging"
  | "updateTab"
  | "closeTab"
  | "setLayout"
  | "setNativeMenuState"
  | "onTransfersChanged"
  | "onReportsChanged"
  | "onSnapshotChanged"
  | "onNativeMenuCommand"
> {
  return {
    setDownloadPreferences: vi.fn<BuckyApi["setDownloadPreferences"]>(
      async (directory, alwaysAsk) => {
        context.snapshot.config = {
          ...context.snapshot.config,
          defaultDownloadDirectory: directory,
          alwaysAskDownloadDirectory: alwaysAsk,
        };
        return context.currentSnapshot();
      },
    ),
    setRowSoftCeiling: vi.fn<BuckyApi["setRowSoftCeiling"]>(async (ceiling) => {
      context.snapshot.config = {
        ...context.snapshot.config,
        rowSoftCeiling: ceiling,
      };
      return context.currentSnapshot();
    }),
    setVerboseLogging: vi.fn<BuckyApi["setVerboseLogging"]>(async (verbose) => {
      context.snapshot.config = {
        ...context.snapshot.config,
        verboseLogging: verbose,
      };
      return context.currentSnapshot();
    }),
    updateTab: vi.fn<BuckyApi["updateTab"]>(async (tab) => {
      const currentState = context.getCurrentState();
      const tabs = currentState.tabs.some((item) => item.id === tab.id)
        ? currentState.tabs.map((item) => (item.id === tab.id ? tab : item))
        : [...currentState.tabs, tab];
      const nextState = {
        ...currentState,
        activeTabId: tab.id,
        tabs,
      };
      context.setCurrentState(nextState);
      return nextState;
    }),
    closeTab: vi.fn<BuckyApi["closeTab"]>(async (closedTabId) => {
      const currentState = context.getCurrentState();
      const remaining = currentState.tabs.filter((tab) => tab.id !== closedTabId);
      const tabs = remaining.length > 0 ? remaining : currentState.tabs;
      const nextState = {
        ...currentState,
        activeTabId:
          currentState.activeTabId === closedTabId ? tabs[0]?.id : currentState.activeTabId,
        tabs,
      };
      context.setCurrentState(nextState);
      return nextState;
    }),
    setLayout: vi.fn<BuckyApi["setLayout"]>(async (layout) => {
      const nextState = {
        ...context.getCurrentState(),
        layout,
      };
      context.setCurrentState(nextState);
      return nextState;
    }),
    setNativeMenuState: vi.fn<BuckyApi["setNativeMenuState"]>(),
    onTransfersChanged: vi.fn<BuckyApi["onTransfersChanged"]>(() => () => undefined),
    onReportsChanged: vi.fn<BuckyApi["onReportsChanged"]>(() => () => undefined),
    onSnapshotChanged: vi.fn<BuckyApi["onSnapshotChanged"]>(() => () => undefined),
    onNativeMenuCommand: vi.fn<BuckyApi["onNativeMenuCommand"]>(() => () => undefined),
  };
}
