/* @vitest-environment jsdom */
import { render } from "@testing-library/react";
import { vi } from "vitest";
import { SidebarProvider } from "../ui/sidebar.js";
import { makeWorkspaceActions, type WorkspaceActions } from "./workspaceFlowTestActions.js";
import { details, page, row, secondRow, tab } from "./workspaceFlowTestFixtures.js";
import { Workspace } from "./Workspace.js";
import type { WorkspaceProps } from "./workspaceTypes.js";

export function renderWorkspace({
  actions = makeWorkspaceActions(),
  browser = {},
  inspector = {},
  layout = { inspectorOpen: true, transferDrawerOpen: true },
  page: pageOverride = page,
  viewportWidth = 1440,
  warnings = { items: [], onDismiss: vi.fn<(key: string) => void>() },
}: {
  actions?: WorkspaceActions;
  browser?: Partial<WorkspaceProps["browser"]>;
  inspector?: Partial<WorkspaceProps["inspector"]>;
  layout?: { inspectorOpen: boolean; transferDrawerOpen: boolean };
  page?: WorkspaceProps["page"];
  viewportWidth?: number;
  warnings?: { items: { key: string; message: string }[]; onDismiss(key: string): void };
} = {}): void {
  installMatchMedia(viewportWidth);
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
    <SidebarProvider>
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
        inspector={{
          details,
          modalOverlayOpen: false,
          previewPending: false,
          ...inspector,
        }}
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
      />
    </SidebarProvider>,
  );
}

function installMatchMedia(viewportWidth: number): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn<(query: string) => MediaQueryList>((query) => {
      const minWidth = Number.parseInt(query.match(/min-width:\s*(\d+)px/u)?.[1] ?? "0", 10);
      const maxWidth = Number.parseInt(
        query.match(/max-width:\s*(\d+)px/u)?.[1] ?? String(Number.MAX_SAFE_INTEGER),
        10,
      );
      return {
        addEventListener: vi.fn<MediaQueryList["addEventListener"]>(),
        addListener: vi.fn<MediaQueryList["addListener"]>(),
        dispatchEvent: vi.fn<MediaQueryList["dispatchEvent"]>(() => true),
        matches: viewportWidth >= minWidth && viewportWidth <= maxWidth,
        media: query,
        onchange: null,
        removeEventListener: vi.fn<MediaQueryList["removeEventListener"]>(),
        removeListener: vi.fn<MediaQueryList["removeListener"]>(),
      };
    }),
  });
}
