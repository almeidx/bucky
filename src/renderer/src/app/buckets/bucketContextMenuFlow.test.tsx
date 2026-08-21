/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, createEvent, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { AppState, RendererSnapshot } from "../../../../shared/types.js";
import {
  connectionId,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeSnapshot,
  makeState,
  nextTick,
  renderWithMockApi,
  tabId,
} from "../../test/appTestHarness.js";
import {
  openBucketContextMenu,
  waitForBucketContextMenuClosed,
} from "./bucketContextMenuFlowTestHelpers.js";
import { renderTwoBucketSidebar } from "./bucketContextMenuNavigationTestHelpers.js";

type SnapshotPushRender = {
  api: BuckyApi;
  initialState: AppState;
  pushSnapshot: (snapshot: RendererSnapshot) => Promise<void>;
};

async function renderWithSnapshotPush(): Promise<SnapshotPushRender> {
  let capturedPush: ((snapshot: RendererSnapshot) => void) | undefined;
  const initialState = makeState();
  const { api } = await renderWithMockApi({
    appState: initialState,
    api: {
      onSnapshotChanged: vi.fn((callback) => {
        capturedPush = callback;
        return () => undefined;
      }),
    },
  });

  return {
    api,
    initialState,
    pushSnapshot: async (snapshot) => {
      await waitFor(() => expect(capturedPush).toBeDefined());
      act(() => {
        capturedPush?.(snapshot);
      });
    },
  };
}

function expectOpenedInNewTab(api: BuckyApi, bucket: string): void {
  expect(
    vi
      .mocked(api.updateTab)
      .mock.calls.some(
        ([tab]) =>
          tab.id !== tabId &&
          tab.connectionId === connectionId &&
          tab.bucket === bucket &&
          tab.prefix === "" &&
          tab.selectedKeys.length === 0 &&
          Array.isArray(tab.selectedRowIds) &&
          tab.selectedRowIds.length === 0 &&
          tab.loaded === false,
      ),
  ).toBe(true);
}

const newTabTriggers = [
  {
    label: "context menu item",
    bucket: "example-backups",
    async trigger(user: ReturnType<typeof userEvent.setup>): Promise<void> {
      const menu = await openBucketContextMenu("example-backups");
      await user.click(within(menu).getByRole("menuitem", { name: "Open in New Tab" }));
    },
  },
  {
    label: "middle click",
    bucket: "logs",
    async trigger(
      _user: ReturnType<typeof userEvent.setup>,
      api: BuckyApi,
      listPrefix: ReturnType<typeof vi.fn<BuckyApi["listPrefix"]>>,
    ): Promise<void> {
      const bucketButton = await screen.findByLabelText("Open bucket logs");
      fireEvent(bucketButton, new MouseEvent("auxclick", { bubbles: true, button: 2 }));
      await nextTick();
      expect(api.updateTab).not.toHaveBeenCalled();
      expect(listPrefix).not.toHaveBeenCalled();

      fireEvent(bucketButton, new MouseEvent("auxclick", { bubbles: true, button: 1 }));
    },
  },
];

describe("bucket context menu flow", () => {
  installAppTestHooks();

  it("opens buckets from the sidebar context menu", async () => {
    const { api, listPrefix } = await renderTwoBucketSidebar();
    const user = userEvent.setup();
    await screen.findByText("example-backups-item.json");
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();

    fireEvent.contextMenu(await screen.findByLabelText("Open bucket logs"), {
      clientX: 96,
      clientY: 220,
    });
    const menu = await screen.findByRole("menu", { name: "Bucket actions for logs" });
    expect(within(menu).getByRole("menuitem", { name: "Open in New Tab" })).toBeInTheDocument();
    await user.click(within(menu).getByRole("menuitem", { name: "Open Bucket" }));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          bucket: "logs",
          prefix: "",
          selectedKeys: [],
          selectedRowIds: [],
        }),
      ),
    );
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({
          bucket: "logs",
          prefix: "",
        }),
      ),
    );
    expect(await screen.findByText("logs-item.json")).toBeInTheDocument();
    expect(screen.queryByRole("menu", { name: /^Bucket actions for /u })).not.toBeInTheDocument();
  });

  it.each(newTabTriggers)(
    "opens sidebar buckets in new tabs from $label",
    async ({ bucket, trigger }) => {
      const { api, listPrefix } = await renderTwoBucketSidebar();
      const user = userEvent.setup();
      await screen.findByText("example-backups-item.json");
      vi.mocked(api.updateTab).mockClear();
      listPrefix.mockClear();

      await trigger(user, api, listPrefix);

      await waitFor(() => expectOpenedInNewTab(api, bucket));
      await waitFor(() =>
        expect(listPrefix).toHaveBeenLastCalledWith(
          expect.objectContaining({
            connectionId,
            bucket,
            prefix: "",
          }),
        ),
      );
      expect(await screen.findByText(`${bucket}-item.json`)).toBeInTheDocument();
      await waitForBucketContextMenuClosed();
    },
  );

  it("surfaces failed sidebar bucket new-tab opens", async () => {
    const { api, listPrefix } = await renderTwoBucketSidebar();
    const user = userEvent.setup();
    await screen.findByText("example-backups-item.json");
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();

    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    const menu = await openBucketContextMenu("logs", { clientX: 96, clientY: 220 });
    await user.click(within(menu).getByRole("menuitem", { name: "Open in New Tab" }));
    await waitForBucketContextMenuClosed();

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          bucket: "logs",
          prefix: "",
          loaded: false,
        }),
      ),
    );
    expect(
      await screen.findByText("Open bucket in new tab failed: State store unavailable."),
    ).toBeInTheDocument();
    expect(listPrefix).not.toHaveBeenCalled();
  });

  it("surfaces stale sidebar bucket new-tab opens", async () => {
    const { api, listPrefix } = await renderTwoBucketSidebar();
    const user = userEvent.setup();
    await screen.findByText("example-backups-item.json");
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();

    vi.mocked(api.updateTab).mockResolvedValueOnce(makeState());
    const menu = await openBucketContextMenu("logs", { clientX: 96, clientY: 220 });
    await user.click(within(menu).getByRole("menuitem", { name: "Open in New Tab" }));
    await waitForBucketContextMenuClosed();

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          bucket: "logs",
          prefix: "",
          loaded: false,
        }),
      ),
    );
    expect(
      await screen.findByText("Tab activation changed. Select the tab again to load it."),
    ).toBeInTheDocument();
    expect(listPrefix).not.toHaveBeenCalled();
  });

  it("copies bucket names from the sidebar context menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    const menu = await openBucketContextMenu();
    await user.click(within(menu).getByRole("menuitem", { name: "Copy Bucket Name" }));

    expect(writeText).toHaveBeenCalledWith("example-backups");
    expect(await screen.findByText("Bucket name copied")).toBeInTheDocument();
    expect(api.updateTab).not.toHaveBeenCalled();
    await waitForBucketContextMenuClosed();
  });

  it("copies inactive bucket names from the sidebar context menu", async () => {
    const { api } = await renderWithMockApi({
      api: {
        listBuckets: vi.fn(async () => [
          {
            name: "example-backups",
            status: "verified" as const,
            manuallyPinned: false,
          },
          {
            name: "logs",
            status: "verified" as const,
            manuallyPinned: false,
          },
        ]),
      },
    });
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    vi.mocked(api.updateTab).mockClear();
    const menu = await openBucketContextMenu("logs", {
      clientX: 96,
      clientY: 244,
    });
    await user.click(within(menu).getByRole("menuitem", { name: "Copy Bucket Name" }));

    expect(writeText).toHaveBeenCalledWith("logs");
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(screen.getByText("manifest.json")).toBeInTheDocument();
    await waitForBucketContextMenuClosed();
  });

  it("surfaces bucket context menu copy failures", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockRejectedValueOnce(new Error("Clipboard denied."));
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    const menu = await openBucketContextMenu();
    await user.click(within(menu).getByRole("menuitem", { name: "Copy Bucket Name" }));

    expect(writeText).toHaveBeenCalledWith("example-backups");
    expect(await screen.findAllByText("Copy bucket name failed: Clipboard denied.")).toHaveLength(
      1,
    );
    expect(api.updateTab).not.toHaveBeenCalled();
    await waitForBucketContextMenuClosed();
  });

  it("closes bucket context menus with Escape and suppresses nested native menus", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    const menu = await openBucketContextMenu();
    const nestedContextMenu = createEvent.contextMenu(menu);
    fireEvent(menu, nestedContextMenu);
    expect(nestedContextMenu.defaultPrevented).toBe(true);

    fireEvent.keyDown(window, { key: "Enter" });
    expect(screen.getByRole("menu", { name: /^Bucket actions for /u })).toBeInTheDocument();

    await user.keyboard("{Escape}");

    await waitForBucketContextMenuClosed();
  });

  it("suppresses stale bucket context menu copy failures after active tab changes", async () => {
    const copyResult = Promise.withResolvers<void>();
    const { api, initialState, pushSnapshot } = await renderWithSnapshotPush();
    const user = userEvent.setup();
    const writeText = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockReturnValueOnce(copyResult.promise);

    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    const menu = await openBucketContextMenu();
    await user.click(within(menu).getByRole("menuitem", { name: "Copy Bucket Name" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("example-backups"));

    await pushSnapshot(makeActiveTabSwitchSnapshot(initialState));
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
    const { api, initialState, pushSnapshot } = await renderWithSnapshotPush();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await screen.findByLabelText("Open bucket example-backups");
    vi.mocked(api.updateTab).mockClear();

    const menu = await openBucketContextMenu();

    await pushSnapshot(makeActiveTabSwitchSnapshot(initialState));
    await user.click(within(menu).getByRole("menuitem", { name: "Copy Bucket Name" }));

    expect(
      await screen.findByText("Bucket context changed. Open the bucket menu again to continue."),
    ).toBeInTheDocument();
    expect(writeText).not.toHaveBeenCalled();
    expect(api.updateTab).not.toHaveBeenCalled();
    await waitForBucketContextMenuClosed();
  });

  it("does not run bucket context menu open actions after active tab changes", async () => {
    const { api, initialState, pushSnapshot } = await renderWithSnapshotPush();
    const user = userEvent.setup();
    await screen.findByLabelText("Open bucket example-backups");
    vi.mocked(api.updateTab).mockClear();

    const menu = await openBucketContextMenu();

    await pushSnapshot(makeActiveTabSwitchSnapshot(initialState));
    await user.click(within(menu).getByRole("menuitem", { name: "Open Bucket" }));

    expect(
      await screen.findByText("Bucket context changed. Open the bucket menu again to continue."),
    ).toBeInTheDocument();
    expect(api.updateTab).not.toHaveBeenCalled();
    await waitForBucketContextMenuClosed();
  });

  it("ignores stale visible buckets after the active tab loses its connection", async () => {
    const { api, initialState, pushSnapshot } = await renderWithSnapshotPush();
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
    const user = userEvent.setup();
    const bucketButton = await screen.findByLabelText("Open bucket example-backups");
    vi.mocked(api.updateTab).mockClear();

    await pushSnapshot(disconnectedSnapshot);

    await user.click(bucketButton);
    fireEvent(bucketButton, new MouseEvent("auxclick", { bubbles: true, button: 1 }));
    fireEvent.contextMenu(bucketButton, { clientX: 96, clientY: 180 });
    await nextTick();

    expect(api.updateTab).not.toHaveBeenCalled();
    expect(screen.queryByRole("menu", { name: /^Bucket actions for /u })).not.toBeInTheDocument();
    expect(bucketButton).not.toHaveAttribute("aria-current");
  });
});
