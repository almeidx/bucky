/* @vitest-environment jsdom */
import { render } from "@testing-library/react";
import { vi } from "vitest";
import { makeWorkspaceActions, type WorkspaceActions } from "./workspaceFlowTestActions.js";
import { details, page, row, secondRow, tab } from "./workspaceFlowTestFixtures.js";
import { Workspace } from "./Workspace.js";
import type { WorkspaceProps } from "./workspaceTypes.js";

export function renderWorkspace({
  actions = makeWorkspaceActions(),
  browser = {},
  layout = { inspectorOpen: true, transferDrawerOpen: true },
  page: pageOverride = page,
  warnings = { items: [], onDismiss: vi.fn<(key: string) => void>() },
}: {
  actions?: WorkspaceActions;
  browser?: Partial<WorkspaceProps["browser"]>;
  layout?: { inspectorOpen: boolean; transferDrawerOpen: boolean };
  page?: WorkspaceProps["page"];
  warnings?: { items: { key: string; message: string }[]; onDismiss(key: string): void };
} = {}): void {
  Object.defineProperty(globalThis, "ResizeObserver", {
    configurable: true,
    value: class ResizeObserver {
      disconnect(): void {}
      observe(): void {}
      unobserve(): void {}
    },
  });
  Object.defineProperty(Element.prototype, "getAnimations", {
    configurable: true,
    value: () => [],
  });
  render(
    <Workspace
      actions={actions}
      browser={{
        activeRowElementId: undefined,
        browserStatusLocation: "Workspace · us-east-1",
        canRefreshEmptyState: false,
        emptyRefreshLabel: "Retry refresh",
        loadAllRequest: { requestId: "load-all", loadedCount: 2, canceling: false },
        pageListRequest: undefined,
        selectedRowIdSet: new Set([row.id]),
        selectedRows: [row],
        tableSort: { column: "name", direction: "asc" },
        visibleRows: [row, secondRow],
        ...browser,
      }}
      inspector={{ details, previewPending: false }}
      layout={layout}
      page={pageOverride}
      refs={{
        filterInputRef: { current: null },
        pathInputRef: { current: null },
        tableRef: { current: null },
      }}
      tab={tab}
      tabs={[tab]}
      warnings={warnings}
    />,
  );
}
