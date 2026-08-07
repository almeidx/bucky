/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../shared/types.js";
import {
  deferred,
  installAppTestHooks,
  makeSnapshot,
  makeState,
  renderWithMockApi,
  tabId,
} from "../../test/appTestHarness.js";
import { connectionShellTab, logsArchiveTab } from "./workspaceTabCloseFlowTestHelpers.js";

type ListBuckets = BuckyApi["listBuckets"];
type OnSnapshotChanged = BuckyApi["onSnapshotChanged"];

describe("workspace tab close stale bucket discovery flow", () => {
  installAppTestHooks();

  it("ignores post-close bucket discovery after active tab snapshot changes", async () => {
    type BucketListResult = Awaited<ReturnType<BuckyApi["listBuckets"]>>;
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const postCloseBuckets = deferred<BucketListResult>();
    const secondTab = connectionShellTab();
    const thirdTab = logsArchiveTab();
    const initialState = makeState();
    const active = initialState.tabs[0]!;
    initialState.tabs = [active, secondTab];
    const switchedSnapshot = makeSnapshot({
      ...initialState,
      activeTabId: thirdTab.id,
      tabs: [secondTab, thirdTab],
    });
    const listBuckets = vi
      .fn<ListBuckets>()
      .mockResolvedValueOnce([
        { name: "example-backups", status: "verified" as const, manuallyPinned: false },
      ])
      .mockImplementationOnce(() => postCloseBuckets.promise);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        listBuckets,
        onSnapshotChanged: vi.fn<OnSnapshotChanged>((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    await screen.findByLabelText("Open bucket example-backups");
    await user.keyboard("{Control>}w{/Control}");

    await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(tabId));
    await waitFor(() => expect(listBuckets).toHaveBeenCalledTimes(2));
    expect(await screen.findByText("Loading buckets.")).toBeInTheDocument();
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      postCloseBuckets.resolve([
        { name: "stale-after-close", status: "verified" as const, manuallyPinned: false },
      ]);
      await postCloseBuckets.promise;
    });

    await waitFor(() => expect(screen.queryByText("Loading buckets.")).not.toBeInTheDocument());
    expect(screen.queryByLabelText("Open bucket stale-after-close")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });
});
