/* @vitest-environment happy-dom */
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../shared/types.js";
import { resetDialog, setDialog } from "../../state/dialogStore.js";
import { resetRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import type { AppChromeActionsOptions } from "./appChromeActionTypes.js";
import { useAppChromeActions } from "./useAppChromeActions.js";

describe("useAppChromeActions", () => {
  afterEach(() => {
    resetDialog();
    resetRendererSnapshot();
  });

  it("reads row-soft-ceiling dialog state at the chrome action boundary", async () => {
    const nextSnapshot = { marker: "snapshot" } as unknown as RendererSnapshot;
    const setRowSoftCeiling = vi.fn<BuckyApi["setRowSoftCeiling"]>(async () => nextSnapshot);
    const applyRowSoftCeilingSnapshot = vi.fn<(next: RendererSnapshot) => void>();
    setDialog({
      kind: "row-ceiling",
      loadedCount: 10_000,
      ceiling: 10_000,
      nextCeiling: 20_000,
    });

    const { result } = renderHook(() =>
      useAppChromeActions(
        chromeOptions({
          api: { setRowSoftCeiling },
          applyRowSoftCeilingSnapshot,
        }),
      ),
    );

    await act(async () => {
      await result.current.rowSoftCeilingActions.confirmRowSoftCeiling();
    });

    expect(setRowSoftCeiling).toHaveBeenCalledWith(20_000);
    expect(applyRowSoftCeilingSnapshot).toHaveBeenCalledWith(nextSnapshot);
  });
});

function chromeOptions({
  api,
  applyRowSoftCeilingSnapshot = vi.fn<(next: RendererSnapshot) => void>(),
}: {
  api: Pick<BuckyApi, "setRowSoftCeiling">;
  applyRowSoftCeilingSnapshot?: AppChromeActionsOptions["snapshotActions"]["applyRowSoftCeilingSnapshot"];
}): AppChromeActionsOptions {
  return {
    api: api as BuckyApi,
    browserRequests: {
      bucketList: { marker: "bucket-list-requests" },
    } as unknown as AppChromeActionsOptions["browserRequests"],
    refs: {
      tableRef: { current: null },
    },
    setters: {
      setBucketListNotice: vi.fn<AppChromeActionsOptions["setters"]["setBucketListNotice"]>(),
      setBuckets: vi.fn<AppChromeActionsOptions["setters"]["setBuckets"]>(),
      setDialog,
      setObjectPage: vi.fn<AppChromeActionsOptions["setters"]["setObjectPage"]>(),
    },
    snapshotActions: {
      applyLayoutState: vi.fn<AppChromeActionsOptions["snapshotActions"]["applyLayoutState"]>(),
      applyRowSoftCeilingSnapshot,
      applyVerboseLoggingSnapshot:
        vi.fn<AppChromeActionsOptions["snapshotActions"]["applyVerboseLoggingSnapshot"]>(),
      latestActiveTab: vi.fn<AppChromeActionsOptions["snapshotActions"]["latestActiveTab"]>(),
    },
  };
}
