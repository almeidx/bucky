/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import {
  act,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { MouseEventHandler } from "react";
import { describe, expect, it, vi } from "vitest";
import type { ObjectRow, RowType } from "../../../../shared/types.js";
import { SelectionContextMenu } from "./SelectionContextMenu.js";
import type { SelectionContextMenuActionHandlers } from "./selectionContextMenuActions.js";

describe("SelectionContextMenu", () => {
  it("renders positioned menu chrome and suppresses nested menu gestures", () => {
    const onMouseDown = vi.fn<MouseEventHandler<HTMLDivElement>>();
    render(
      <div onMouseDown={onMouseDown} role="presentation">
        <SelectionContextMenu
          position={{ x: 96, y: 128 }}
          selectedRows={[row("prefix:configs/", "prefix")]}
          onClose={vi.fn<() => void>()}
          {...actionHandlers()}
        />
      </div>,
    );

    const menu = screen.getByRole("menu", { name: "Selection actions" });
    expect(menu.parentElement).toHaveStyle({ position: "fixed" });
    expect(menu.querySelectorAll('[data-slot="context-menu-group"]')).toHaveLength(5);
    expect(menu.querySelectorAll('[data-slot="context-menu-separator"]')).toHaveLength(4);
    expect(within(menu).getByRole("menuitem", { name: "Open in New Tab" })).toBeInTheDocument();
    expect(within(menu).getByRole("menuitem", { name: "Delete" })).toHaveAttribute(
      "data-variant",
      "destructive",
    );
    expect(within(menu).queryByRole("menuitem", { name: "Create Presigned URL" })).toBeNull();

    const nestedContextMenu = createEvent.contextMenu(menu);
    fireEvent(menu, nestedContextMenu);
    expect(nestedContextMenu.defaultPrevented).toBe(true);

    fireEvent.mouseDown(menu);
    expect(onMouseDown).not.toHaveBeenCalled();
  });

  it("closes before dispatching menu item actions", async () => {
    const order: string[] = [];
    const menuHandlers = actionHandlers({
      onPresign: (key) => order.push(`presign:${key}`),
    });
    render(
      <SelectionContextMenu
        position={{ x: 24, y: 32 }}
        selectedRows={[row("object:manifest.json", "object")]}
        onClose={() => order.push("close")}
        {...menuHandlers}
      />,
    );

    await userEvent.click(screen.getByRole("menuitem", { name: "Create Presigned URL" }));

    expect(order).toEqual(["close", "presign:manifest.json"]);
  });

  it("copies the public URL from the file context menu", async () => {
    const actions = actionHandlers();
    render(
      <SelectionContextMenu
        position={{ x: 24, y: 32 }}
        selectedRows={[row("object:manifest.json", "object")]}
        onClose={vi.fn<() => void>()}
        {...actions}
      />,
    );
    await userEvent.click(screen.getByRole("menuitem", { name: "Copy public URL" }));
    expect(actions.onCopyPublicUrl).toHaveBeenCalledOnce();
  });

  it("requests dismissal from Escape", async () => {
    const onClose = vi.fn<() => void>();
    render(
      <SelectionContextMenu
        position={{ x: 24, y: 32 }}
        selectedRows={[row("object:manifest.json", "object")]}
        onClose={onClose}
        {...actionHandlers()}
      />,
    );

    await waitFor(() => expect(screen.getByRole("menu")).toHaveFocus());
    await userEvent.keyboard("{Escape}");

    expect(onClose).toHaveBeenCalledOnce();
  });

  it("requests dismissal from an outside pointer interaction", async () => {
    const onClose = vi.fn<() => void>();
    vi.useFakeTimers();
    try {
      render(
        <SelectionContextMenu
          position={{ x: 24, y: 32 }}
          selectedRows={[row("object:manifest.json", "object")]}
          onClose={onClose}
          {...actionHandlers()}
        />,
      );

      await act(async () => vi.advanceTimersByTimeAsync(0));
      expect(screen.getByRole("menu")).toBeInTheDocument();
      await act(async () => vi.advanceTimersByTimeAsync(500));
      fireEvent.pointerDown(document.body);
      fireEvent.mouseDown(document.body);
      fireEvent.click(document.body);

      expect(onClose).toHaveBeenCalled();
    } finally {
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  });
});

function actionHandlers(
  overrides: Partial<SelectionContextMenuActionHandlers> = {},
): SelectionContextMenuActionHandlers {
  return {
    onCalculateSize: vi.fn<() => void>(),
    onCopyKeys: vi.fn<() => void>(),
    onCopyRemote: vi.fn<() => void>(),
    onCopyPublicUrl: vi.fn<() => void>(),
    onCopyUris: vi.fn<() => void>(),
    onDelete: vi.fn<() => void>(),
    onDownload: vi.fn<() => void>(),
    onDownloadOptions: vi.fn<() => void>(),
    onMetadata: vi.fn<(key: string) => void>(),
    onOpenNewTab: vi.fn<(prefix: string) => void>(),
    onPresign: vi.fn<(key: string) => void>(),
    onPreview: vi.fn<(key: string) => void>(),
    onRename: vi.fn<() => void>(),
    onTags: vi.fn<(key: string) => void>(),
    ...overrides,
  };
}

function row(id: string, type: RowType): ObjectRow {
  const key = id.slice(id.indexOf(":") + 1);
  return {
    displayName: key.replace(/\/$/u, "") || key,
    id,
    key,
    type,
  };
}
