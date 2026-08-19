/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { RendererSnapshot } from "../../../../shared/types.js";
import {
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeSnapshot,
  makeState,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("bucket context menu stale navigation flow", () => {
  installAppTestHooks();

  it("does not run bucket context menu open actions after active tab changes", async () => {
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
    await screen.findByLabelText("Open bucket example-backups");
    vi.mocked(api.updateTab).mockClear();

    fireEvent.contextMenu(await screen.findByLabelText("Open bucket example-backups"), {
      clientX: 96,
      clientY: 180,
    });
    const menu = await screen.findByRole("menu", { name: /^Bucket actions for /u });

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await user.click(within(menu).getByRole("menuitem", { name: "Open Bucket" }));

    expect(
      await screen.findByText("Bucket context changed. Open the bucket menu again to continue."),
    ).toBeInTheDocument();
    expect(api.updateTab).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.queryByRole("menu", { name: /^Bucket actions for /u })).not.toBeInTheDocument(),
    );
  });

  it("ignores stale visible buckets after the active tab loses its connection", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const primaryTab = initialState.tabs[0]!;
    const disconnectedSnapshot = makeSnapshot({
      ...initialState,
      tabs: [
        {
          ...primaryTab,
          connectionId: undefined,
          bucket: undefined,
          prefix: "",
          selectedKeys: [],
          selectedRowIds: [],
          loaded: false,
          historyBack: [],
          historyForward: [],
        },
      ],
    });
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
    const bucketButton = await screen.findByLabelText("Open bucket example-backups");
    vi.mocked(api.updateTab).mockClear();

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(disconnectedSnapshot);
    });

    await user.click(bucketButton);
    fireEvent(bucketButton, new MouseEvent("auxclick", { bubbles: true, button: 1 }));
    fireEvent.contextMenu(bucketButton, { clientX: 96, clientY: 180 });
    await nextTick();

    expect(api.updateTab).not.toHaveBeenCalled();
    expect(screen.queryByRole("menu", { name: /^Bucket actions for /u })).not.toBeInTheDocument();
    expect(bucketButton).not.toHaveAttribute("aria-current");
  });
});
