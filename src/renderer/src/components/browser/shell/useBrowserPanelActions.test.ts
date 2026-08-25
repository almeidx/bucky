/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import type { MouseEvent as ReactMouseEvent } from "react";
import type { BrowseTabState } from "../../../../../shared/types.js";
import {
  isBlankWorkspaceContextMenuTarget,
  useBrowserPanelActions,
} from "./useBrowserPanelActions.js";

describe("blank workspace context-menu targeting", () => {
  it("accepts only empty list space, not rows, headers, or interactive controls", () => {
    const blank = document.createElement("div");
    const row = document.createElement("tr");
    row.dataset.objectRow = "";
    const rowCell = document.createElement("td");
    row.append(rowCell);
    const header = document.createElement("thead");
    const headerCell = document.createElement("th");
    header.append(headerCell);
    const button = document.createElement("button");
    const outside = document.createElement("div");
    blank.append(row, header, button);

    expect(isBlankWorkspaceContextMenuTarget(blank, blank)).toBe(true);
    expect(isBlankWorkspaceContextMenuTarget(rowCell, blank)).toBe(false);
    expect(isBlankWorkspaceContextMenuTarget(headerCell, blank)).toBe(false);
    expect(isBlankWorkspaceContextMenuTarget(button, blank)).toBe(false);
    expect(isBlankWorkspaceContextMenuTarget(outside, blank)).toBe(false);
    expect(isBlankWorkspaceContextMenuTarget(null)).toBe(false);
  });

  it("opens the workspace menu at the pointer with a captured tab source", () => {
    const showWorkspaceContextMenu = vi.fn();
    const actions = useBrowserPanelActions({
      cancelLoadAllRows: vi.fn(),
      cancelPageListRequest: vi.fn(),
      latestActiveTab: () =>
        ({
          id: "tab-1",
          connectionId: "connection-1",
          bucket: "example-backups",
          prefix: "docs/",
        }) as BrowseTabState,
      objectSelection: {
        handleTableKeyDown: vi.fn(),
        openRowContextMenu: vi.fn(),
        selectRow: vi.fn(),
      },
      onTableScroll: vi.fn(),
      openFolderInNewTab: vi.fn(),
      openRow: vi.fn(),
      prefetchNextPage: vi.fn(),
      refreshPrefix: vi.fn(),
      requestSort: vi.fn(async () => undefined),
      showWorkspaceContextMenu,
    });
    const preventDefault = vi.fn();
    const target = document.createElement("div");

    actions.onWorkspaceContextMenu({
      target,
      currentTarget: target,
      clientX: 320,
      clientY: 180,
      preventDefault,
    } as unknown as ReactMouseEvent<HTMLDivElement>);

    expect(preventDefault).toHaveBeenCalledOnce();
    expect(showWorkspaceContextMenu).toHaveBeenCalledWith({
      x: 320,
      y: 180,
      source: {
        tabId: "tab-1",
        connectionId: "connection-1",
        bucket: "example-backups",
        prefix: "docs/",
      },
    });

    actions.onWorkspaceContextMenu({
      target,
      currentTarget: target,
      clientX: 0,
      clientY: 180,
      preventDefault,
    } as unknown as ReactMouseEvent<HTMLDivElement>);

    expect(showWorkspaceContextMenu).toHaveBeenLastCalledWith({
      x: 0,
      y: 180,
      source: expect.objectContaining({ tabId: "tab-1" }),
    });
  });
});
