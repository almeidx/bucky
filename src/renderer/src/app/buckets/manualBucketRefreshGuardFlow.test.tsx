/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../shared/types.js";
import {
  connectionId,
  deferred,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeSnapshot,
  makeState,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import { saveAndOpenManualBucket } from "./manualBucketGuardFlowTestHelpers.js";

describe("manual bucket refresh guard flow", () => {
  installAppTestHooks();

  it("does not open already pinned manual buckets after active tab changes during bucket refresh", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const bucketRefresh = deferred<Awaited<ReturnType<BuckyApi["listBuckets"]>>>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const baseConnection = makeSnapshot(initialState).config.connections[0]!;
    const listBuckets = vi
      .fn()
      .mockResolvedValueOnce([
        { name: "example-backups", status: "verified" as const, manuallyPinned: false },
      ])
      .mockImplementationOnce(() => bucketRefresh.promise);
    const { api } = await renderWithMockApi({
      appState: initialState,
      config: {
        connections: [
          {
            ...baseConnection,
            pinnedBuckets: ["example-backups", "logs"],
          },
        ],
      },
      api: {
        listBuckets,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    await waitFor(() => expect(listBuckets).toHaveBeenCalledWith(connectionId));
    vi.mocked(api.updateConnection).mockClear();
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.listPrefix).mockClear();
    listBuckets.mockClear();

    await saveAndOpenManualBucket(user, "logs");

    expect(api.updateConnection).not.toHaveBeenCalled();
    await waitFor(() => expect(listBuckets).toHaveBeenCalledWith(connectionId));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      bucketRefresh.resolve([
        { name: "example-backups", status: "verified" as const, manuallyPinned: false },
        { name: "logs", status: "verified" as const, manuallyPinned: true },
      ]);
      await bucketRefresh.promise;
    });

    expect(
      await screen.findByText(
        "Manual bucket context changed. Open the bucket dialog again to continue.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Manual Bucket dialog" })).toBeNull();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(api.listPrefix).not.toHaveBeenCalled();
  });
});
