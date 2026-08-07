/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { RendererSnapshot } from "../../../../shared/types.js";
import {
  deferred,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import {
  openBucketContextMenu,
  waitForBucketContextMenuClosed,
} from "./bucketContextMenuFlowTestHelpers.js";

describe("bucket context menu stale copy flow", () => {
  installAppTestHooks();

  it("suppresses stale bucket context menu copy failures after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const copyResult = deferred<void>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    const writeText = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockReturnValueOnce(copyResult.promise);

    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    const menu = await openBucketContextMenu();
    await user.click(within(menu).getByRole("menuitem", { name: "Copy Bucket Name" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("example-backups"));
    await waitFor(() => expect(pushSnapshot).toBeDefined());

    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      copyResult.reject(new Error("Clipboard denied."));
      await copyResult.promise.catch(() => undefined);
    });

    expect(
      await screen.findByText("Copy context changed. Repeat the copy action to continue."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Copy bucket name failed: Clipboard denied.")).toBeNull();
    await waitForBucketContextMenuClosed();
    expect(api.updateTab).not.toHaveBeenCalled();
  });

  it("does not copy bucket names from stale context menus after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await screen.findByLabelText("Open bucket example-backups");
    vi.mocked(api.updateTab).mockClear();

    const menu = await openBucketContextMenu();

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await user.click(within(menu).getByRole("menuitem", { name: "Copy Bucket Name" }));

    expect(
      await screen.findByText("Bucket context changed. Open the bucket menu again to continue."),
    ).toBeInTheDocument();
    expect(writeText).not.toHaveBeenCalled();
    expect(api.updateTab).not.toHaveBeenCalled();
    await waitForBucketContextMenuClosed();
  });
});
