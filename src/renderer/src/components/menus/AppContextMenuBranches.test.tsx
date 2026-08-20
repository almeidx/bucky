/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BucketSummary, ObjectRow } from "../../../../shared/types.js";
import type { CopyContextSource, DialogSource } from "../../state/dialogSources.js";
import type {
  BucketContextMenuState,
  ContextMenuState,
  WorkspaceContextMenuState,
} from "../../state/contextMenuStore.js";
import { AppBucketContextMenu } from "./AppContextMenuLayer.js";
import type { AppContextMenuBindings } from "./appContextMenuBindings.js";
import { AppSelectionContextMenu } from "./AppContextMenuLayer.js";
import { AppWorkspaceContextMenu } from "./AppContextMenuLayer.js";
import { bucketMenu, objectMenu } from "./contextMenuTestFixtures.js";

afterEach(() => {
  cleanup();
});

describe("AppContextMenu branches", () => {
  it("binds and renders the active selection context menu branch", async () => {
    const menu = objectMenu();
    const bindings = createBindings();
    const onClose = vi.fn<() => void>();
    vi.mocked(bindings.runContextMenuAction).mockImplementation((_menu, action) => action(menu));

    render(<AppSelectionContextMenu bindings={bindings} contextMenu={menu} onClose={onClose} />);

    const renderedMenu = screen.getByRole("menu", { name: "Selection actions" });
    expect(within(renderedMenu).getByRole("menuitem", { name: "Delete" })).toHaveAttribute(
      "data-variant",
      "destructive",
    );
    expect(within(renderedMenu).queryByRole("menuitem", { name: "New Folder" })).toBeNull();
    await userEvent.click(within(renderedMenu).getByRole("menuitem", { name: "Copy S3 URIs" }));

    expect(onClose).toHaveBeenCalledOnce();
    expect(bindings.copySelection).toHaveBeenCalledWith("uri", menu.rows, menu.source);
  });

  it("renders distinct empty-workspace creation actions against the captured source", async () => {
    const bindings = createBindings();
    const onClose = vi.fn<() => void>();
    const menu = {
      x: 120,
      y: 80,
      source: objectMenu().source,
    } satisfies WorkspaceContextMenuState;

    render(<AppWorkspaceContextMenu bindings={bindings} contextMenu={menu} onClose={onClose} />);

    const renderedMenu = screen.getByRole("menu", { name: "Empty file list actions" });
    expect(within(renderedMenu).queryByRole("menuitem", { name: "Delete" })).toBeNull();
    await userEvent.click(within(renderedMenu).getByRole("menuitem", { name: "New Folder" }));

    expect(onClose).toHaveBeenCalled();
    await vi.waitFor(() =>
      expect(bindings.openCreateObjectDialog).toHaveBeenCalledWith("folder", menu.source),
    );
  });

  it("binds and renders the active bucket context menu branch", async () => {
    const menu = bucketMenu();
    const bindings = createBindings();
    const onClose = vi.fn<() => void>();
    vi.mocked(bindings.runBucketContextMenuAction).mockImplementation((_menu, action) =>
      action(menu),
    );

    render(<AppBucketContextMenu bindings={bindings} bucketContextMenu={menu} onClose={onClose} />);

    const renderedMenu = screen.getByRole("menu", {
      name: `Bucket actions for ${menu.bucket.name}`,
    });
    expect(within(renderedMenu).getByRole("menuitem", { name: "Delete Bucket" })).toHaveAttribute(
      "data-variant",
      "destructive",
    );
    expect(renderedMenu.querySelectorAll('[data-slot="context-menu-group"]')).toHaveLength(3);
    expect(renderedMenu.querySelectorAll('[data-slot="context-menu-separator"]')).toHaveLength(2);
    await userEvent.click(within(renderedMenu).getByRole("menuitem", { name: "Copy Bucket Name" }));

    expect(onClose).toHaveBeenCalledOnce();
    expect(bindings.copyText).toHaveBeenCalledWith(
      "Copy bucket name",
      menu.bucket.name,
      menu.source,
    );
  });
});

function createBindings(): AppContextMenuBindings {
  return {
    calculateFolderSize: vi.fn<() => void>(),
    chooseBucket: vi.fn<(bucketName: string) => void>(),
    copySelection:
      vi.fn<(format: "key" | "uri", rows?: ObjectRow[], source?: DialogSource) => void>(),
    copyText: vi.fn<(label: string, value: string, source?: CopyContextSource) => void>(),
    openBucketInNewTab: vi.fn<(bucketName: string) => void>(),
    openCopyDialog: vi.fn<(rows: ObjectRow[], source: DialogSource) => void>(),
    openCreateObjectDialog: vi.fn<AppContextMenuBindings["openCreateObjectDialog"]>(),
    openFolderInNewTab: vi.fn<(row: ObjectRow) => void>(),
    openMetadataDialog: vi.fn<(key: string) => void>(),
    openPresignDialog: vi.fn<(key: string) => void>(),
    openRenameDialog: vi.fn<(rows?: ObjectRow[], source?: DialogSource) => void>(),
    openTagsDialog: vi.fn<(key: string) => void>(),
    previewObject: vi.fn<(key: string) => void>(),
    requestDelete: vi.fn<(rows?: ObjectRow[], source?: DialogSource) => void>(),
    requestDeleteBucket:
      vi.fn<(bucket: BucketSummary, source: BucketContextMenuState["source"]) => void>(),
    requestDownload:
      vi.fn<(showOptions?: boolean, rows?: ObjectRow[], source?: DialogSource) => void>(),
    runBucketContextMenuAction:
      vi.fn<
        (
          menu: BucketContextMenuState | undefined,
          action: (menu: BucketContextMenuState) => void,
        ) => void
      >(),
    runContextMenuAction:
      vi.fn<
        (menu: ContextMenuState | undefined, action: (menu: ContextMenuState) => void) => void
      >(),
  };
}
