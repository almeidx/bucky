/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../shared/types.js";
import {
  emitNativeMenuCommand,
  installAppTestHooks,
  makeSnapshot,
  makeState,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import { renderPendingStartup, trackUnhandledRejections } from "./appStartupFlowTestHelpers.js";

describe("Bucky renderer startup flow", () => {
  installAppTestHooks();

  describe("boot failure", () => {
    it("surfaces startup snapshot failures and retries without unhandled rejection", async () => {
      const rejectionTracker = trackUnhandledRejections();
      const snapshot = makeSnapshot(makeState());
      const snapshotRequest = vi
        .fn<BuckyApi["snapshot"]>()
        .mockRejectedValueOnce(new Error("Snapshot IPC failed."))
        .mockResolvedValueOnce(snapshot);
      try {
        await renderWithMockApi({ api: { snapshot: snapshotRequest } });
        const user = userEvent.setup();

        const alert = await screen.findByRole("alert");
        expect(screen.getByRole("heading", { name: "Bucky couldn't start" })).toBeInTheDocument();
        expect(alert).toHaveTextContent("Snapshot IPC failed.");
        await nextTick();
        expect(rejectionTracker.unhandled).toEqual([]);

        await user.click(screen.getByRole("button", { name: "Retry startup" }));

        expect(await screen.findByText("manifest.json")).toBeInTheDocument();
        expect(snapshotRequest).toHaveBeenCalledTimes(2);
        await nextTick();
        expect(rejectionTracker.unhandled).toEqual([]);
      } finally {
        rejectionTracker.stop();
      }
    });

    it("ignores snapshot-bound native menu commands before startup finishes", async () => {
      const snapshotRequest = vi
        .fn<BuckyApi["snapshot"]>()
        .mockRejectedValue(new Error("Snapshot IPC failed."));
      const { api } = await renderWithMockApi({ api: { snapshot: snapshotRequest } });

      const alert = await screen.findByRole("alert");
      expect(screen.getByRole("heading", { name: "Bucky couldn't start" })).toBeInTheDocument();

      await emitNativeMenuCommand(api, "toggle-inspector");
      await emitNativeMenuCommand(api, "toggle-diagnostics");
      await emitNativeMenuCommand(api, "toggle-transfers");

      await nextTick();
      expect(api.setLayout).not.toHaveBeenCalled();
      expect(alert).toHaveTextContent("Snapshot IPC failed.");
      expect(screen.queryByLabelText("Diagnostics")).not.toBeInTheDocument();
      expect(screen.queryByRole("region", { name: "Transfers" })).not.toBeInTheDocument();
    });
  });

  describe("snapshot lifecycle", () => {
    it("does not update the app UI store after unmounting during startup snapshot load", async () => {
      const snapshotRequest = await renderPendingStartup();
      const { appUiStore } = await import("../../state/appUiStore.js");

      expect(
        await screen.findByRole("status", { name: "Restoring your workspace" }),
      ).toBeInTheDocument();

      cleanup();
      expect(appUiStore.state).toEqual({ draggingUpload: false });

      await act(async () => {
        snapshotRequest.reject(new Error("Late startup failure."));
        await snapshotRequest.promise.catch(() => undefined);
        await nextTick();
      });

      expect(appUiStore.state).toEqual({ draggingUpload: false });
    });

    it("does not update the renderer snapshot store after unmounting during startup snapshot load", async () => {
      const snapshotRequest = await renderPendingStartup();
      const { INITIAL_RENDERER_SNAPSHOT_STATE, rendererSnapshotStore } =
        await import("../../state/rendererSnapshotStore.js");

      expect(
        await screen.findByRole("status", { name: "Restoring your workspace" }),
      ).toBeInTheDocument();

      cleanup();
      expect(rendererSnapshotStore.state).toEqual(INITIAL_RENDERER_SNAPSHOT_STATE);

      await act(async () => {
        snapshotRequest.resolve(makeSnapshot(makeState()));
        await snapshotRequest.promise;
        await nextTick();
      });

      expect(rendererSnapshotStore.state).toEqual(INITIAL_RENDERER_SNAPSHOT_STATE);
    });

    it("ignores stale StrictMode startup snapshot resolutions", async () => {
      const staleSnapshotRequest = Promise.withResolvers<RendererSnapshot>();
      const staleSnapshot = makeSnapshot(makeState({ connectionId: undefined, bucket: undefined }));
      const currentSnapshot = makeSnapshot(
        makeState({ connectionId: undefined, bucket: undefined, prefix: "current/" }),
      );
      const snapshot = vi
        .fn<BuckyApi["snapshot"]>()
        .mockImplementationOnce(() => staleSnapshotRequest.promise)
        .mockResolvedValueOnce(currentSnapshot);
      await renderWithMockApi({ api: { snapshot }, strictMode: true });
      const { rendererSnapshotStore } = await import("../../state/rendererSnapshotStore.js");

      await waitFor(() => expect(snapshot).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(rendererSnapshotStore.state.snapshot).toBe(currentSnapshot));

      await act(async () => {
        staleSnapshotRequest.resolve(staleSnapshot);
        await staleSnapshotRequest.promise;
        await nextTick();
      });

      expect(rendererSnapshotStore.state.snapshot).toBe(currentSnapshot);
    });
  });

  describe("prefix persistence", () => {
    it("surfaces startup prefix state persistence failures without unhandled rejection", async () => {
      const rejectionTracker = trackUnhandledRejections();
      const updateTab = vi.fn<BuckyApi["updateTab"]>(async () => {
        throw new Error("State store unavailable.");
      });
      try {
        await renderWithMockApi({ api: { updateTab } });

        expect(await screen.findByText("manifest.json")).toBeInTheDocument();
        expect(
          screen.getAllByText("Prefix state update failed: State store unavailable.").length,
        ).toBeGreaterThan(0);
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        await nextTick();
        expect(rejectionTracker.unhandled).toEqual([]);
      } finally {
        rejectionTracker.stop();
      }
    });
  });
});
