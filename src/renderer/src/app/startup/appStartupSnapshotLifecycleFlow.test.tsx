/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../shared/types.js";
import {
  deferred,
  installAppTestHooks,
  makeSnapshot,
  makeState,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import { renderPendingStartup } from "./appStartupFlowTestHelpers.js";

describe("Bucky renderer startup snapshot lifecycle flow", () => {
  installAppTestHooks();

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
    const staleSnapshotRequest = deferred<RendererSnapshot>();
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
