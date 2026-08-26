/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, createEvent, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../../shared/types.js";
import {
  connectionId,
  expectPreviewOverlay,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  nextTick,
  renderWithMockApi,
  tabId,
} from "../../../test/appTestHarness.js";

type User = ReturnType<typeof userEvent.setup>;

describe("object selection context-menu flow", () => {
  installAppTestHooks();

  it("opens a row context menu and copies the selected prefix S3 URI", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await screen.findByText("configs");
    vi.mocked(api.updateTab).mockClear();

    const menu = await openRowContextMenu(screen.getByText("configs"), 96, 128);
    const nestedContextMenu = createEvent.contextMenu(menu);
    fireEvent(menu, nestedContextMenu);
    expect(nestedContextMenu.defaultPrevented).toBe(true);
    await expectSelectedKeys(api, ["configs/"]);
    expect(within(menu).queryByRole("menuitem", { name: "Create Presigned URL" })).toBeNull();

    await user.click(within(menu).getByRole("menuitem", { name: "Copy S3 URIs" }));

    expect(writeText).toHaveBeenLastCalledWith("s3://example-backups/configs/");
    await expectMenuClosed();
  });

  it("uses the positioned menu primitive for zero-coordinate events", async () => {
    const { api } = await renderWithMockApi();
    await screen.findByText("configs");
    vi.mocked(api.updateTab).mockClear();

    const menu = await openRowContextMenu(screen.getByText("configs"), 0, 0);

    expect(menu.parentElement).toHaveStyle({ position: "fixed" });
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/"],
          selectedRowIds: ["prefix:configs/"],
        }),
      ),
    );
  });

  it("copies keys and starts deletes from the row context menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    const objectList = screen.getByLabelText("Object list");
    const manifestRow = () => within(objectList).getByText("manifest.json");

    let menu = await openRowContextMenu(manifestRow(), 140, 150);
    await expectSelectedKeys(api, ["manifest.json"]);
    await user.click(within(menu).getByRole("menuitem", { name: "Copy Keys" }));

    expect(writeText).toHaveBeenLastCalledWith("manifest.json");
    await expectMenuClosed();

    menu = await openRowContextMenu(manifestRow(), 140, 150);
    await user.click(within(menu).getByRole("menuitem", { name: "Delete" }));
    expect(await screen.findByText("Review the captured delete request.")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Confirm delete"));

    await waitFor(() =>
      expect(api.startDelete).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
      }),
    );
  });

  it.each([
    {
      name: "middle click",
      trigger: async (api: BuckyApi) => {
        const row = screen.getByText("configs").closest("tr");
        expect(row).not.toBeNull();
        fireEvent(row!, new MouseEvent("auxclick", { bubbles: true, button: 2, cancelable: true }));
        expect(api.updateTab).not.toHaveBeenCalled();
        fireEvent(row!, new MouseEvent("auxclick", { bubbles: true, button: 1, cancelable: true }));
      },
    },
    {
      name: "the context menu",
      trigger: async (_api: BuckyApi, user: User) => {
        const menu = await openRowContextMenu(screen.getByText("configs"), 96, 128);
        await user.click(within(menu).getByRole("menuitem", { name: "Open in New Tab" }));
      },
    },
  ])("opens folders in new tabs from $name", async ({ trigger }) => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("configs");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.listPrefix).mockClear();

    await trigger(api, user);

    await waitFor(() =>
      expect(
        vi
          .mocked(api.updateTab)
          .mock.calls.some(
            ([tab]) =>
              tab.id !== tabId &&
              tab.bucket === "example-backups" &&
              tab.prefix === "configs/" &&
              tab.filterText === "" &&
              tab.selectedKeys.length === 0 &&
              tab.selectedRowIds?.length === 0 &&
              tab.loaded === false &&
              tab.historyBack?.length === 0 &&
              tab.historyForward?.length === 0,
          ),
      ).toBe(true),
    );
    await waitFor(() =>
      expect(api.listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({
          bucket: "example-backups",
          prefix: "configs/",
        }),
      ),
    );
    await expectMenuClosed();
  });

  it.each([
    {
      menuItem: "Create Presigned URL",
      heading: "Presigned GET",
      verify: async (api: BuckyApi, user: User) => {
        await user.click(screen.getByLabelText("Generate presigned URL"));
        await waitFor(() =>
          expect(api.presign).toHaveBeenCalledWith({
            connectionId,
            bucket: "example-backups",
            key: "manifest.json",
            expiresInSeconds: 3600,
            filename: undefined,
          }),
        );
      },
    },
    {
      menuItem: "Rewrite metadata",
      heading: "Rewrite metadata",
      verify: async () => {
        expect(
          screen.getByText("Rewrites this object").closest('[data-slot="alert"]'),
        ).toBeInTheDocument();
        expect(screen.getByLabelText("Content type")).toHaveValue("application/json");
        expect(screen.getByLabelText("User metadata")).toHaveValue("owner=ops");
      },
    },
  ])(
    "opens the $heading flow from a single-object context menu",
    async ({ menuItem, heading, verify }) => {
      const { api } = await renderWithMockApi();
      const user = userEvent.setup();
      await screen.findByText("manifest.json");
      vi.mocked(api.headObject).mockClear();

      const menu = await openRowContextMenu(screen.getByText("manifest.json"), 140, 150);
      await user.click(within(menu).getByRole("menuitem", { name: menuItem }));

      expect(await screen.findByRole("heading", { name: heading })).toBeInTheDocument();
      await expectManifestHeadObject(api);
      await verify(api, user);
    },
  );

  it("opens object previews from a single-object context menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.headObject).mockClear();
    const objectList = screen.getByLabelText("Object list");
    objectList.focus();

    const menu = await openRowContextMenu(screen.getByText("manifest.json"), 140, 150);
    await user.click(within(menu).getByRole("menuitem", { name: "Preview" }));

    await expectManifestHeadObject(api);
    await expectManifestPreview(api);
    await expectMenuClosed();
    const dialog = expectPreviewOverlay();
    await waitFor(() => expect(dialog).toHaveFocus());

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "manifest.json" })).not.toBeInTheDocument(),
    );
    expect(objectList).toHaveFocus();
  });

  it("shows previews in an overlay without opening the inspector from a single-object context menu", async () => {
    const { api } = await renderWithMockApi({
      appState: makeState({}, { inspectorOpen: false }),
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.setLayout).mockClear();
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.preview).mockClear();

    expect(document.querySelector("aside.inspector")).not.toBeInTheDocument();

    const menu = await openRowContextMenu(screen.getByText("manifest.json"), 140, 150);
    await user.click(within(menu).getByRole("menuitem", { name: "Preview" }));

    await expectManifestPreview(api);
    expect(api.setLayout).not.toHaveBeenCalled();
    expect(document.querySelector("aside.inspector")).not.toBeInTheDocument();
    expectPreviewOverlay();
  });

  it("does not run row context menu actions after active tab changes", async () => {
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
    await screen.findByText("configs");
    vi.mocked(api.updateTab).mockClear();

    await openRowContextMenu(screen.getByText("configs"), 96, 128);
    await expectSelectedKeys(api, ["configs/"]);

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });

    const currentMenu = await screen.findByRole("menu", { name: "Selection actions" });
    await user.click(within(currentMenu).getByRole("menuitem", { name: "Copy S3 URIs" }));

    expect(
      await screen.findByText(
        "Context menu selection changed. Open the menu again to act on items.",
      ),
    ).toBeInTheDocument();
    await expectMenuClosed();
    expect(writeText).not.toHaveBeenCalled();
  });

  it("surfaces context-menu selection persistence failures without opening the menu", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi();
    await screen.findByText("configs");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      fireEvent.contextMenu(screen.getByText("configs"), { clientX: 96, clientY: 128 });

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({
            selectedKeys: ["configs/"],
            selectedRowIds: ["prefix:configs/"],
          }),
        ),
      );
      expect(
        screen.getAllByText("Selection update failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.queryByRole("menu", { name: "Selection actions" })).not.toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});

async function openRowContextMenu(
  target: HTMLElement,
  clientX: number,
  clientY: number,
): Promise<HTMLElement> {
  fireEvent.contextMenu(target, { clientX, clientY });
  return screen.findByRole("menu", { name: "Selection actions" });
}

async function expectMenuClosed(): Promise<void> {
  await waitFor(() =>
    expect(screen.queryByRole("menu", { name: "Selection actions" })).not.toBeInTheDocument(),
  );
}

async function expectSelectedKeys(api: BuckyApi, selectedKeys: string[]): Promise<void> {
  await waitFor(() =>
    expect(api.updateTab).toHaveBeenLastCalledWith(expect.objectContaining({ selectedKeys })),
  );
}

async function expectManifestHeadObject(api: BuckyApi): Promise<void> {
  await waitFor(() =>
    expect(api.headObject).toHaveBeenCalledWith(
      connectionId,
      "example-backups",
      "manifest.json",
      false,
    ),
  );
}

async function expectManifestPreview(api: BuckyApi): Promise<void> {
  await waitFor(() =>
    expect(api.preview).toHaveBeenCalledWith(
      expect.objectContaining({
        connectionId,
        bucket: "example-backups",
        key: "manifest.json",
        requestId: expect.stringMatching(/^preview-/u),
      }),
    ),
  );
}
