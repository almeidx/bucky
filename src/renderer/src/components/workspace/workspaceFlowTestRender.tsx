/* @vitest-environment happy-dom */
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
  sidebarDefaultOpen = true,
  viewportWidth = 1440,
  warnings = { items: [], onDismiss: vi.fn<(key: string) => void>() },
}: {
  actions?: WorkspaceActions;
  browser?: Partial<WorkspaceProps["browser"]>;
  inspector?: Partial<WorkspaceProps["inspector"]>;
  layout?: { inspectorOpen: boolean; transferDrawerOpen: boolean };
  page?: WorkspaceProps["page"];
  sidebarDefaultOpen?: boolean;
  viewportWidth?: number;
  warnings?: { items: { key: string; message: string }[]; onDismiss(key: string): void };
} = {}): void {
  installMatchMedia(viewportWidth);
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    value: viewportWidth,
  });
  const workspaceWidth =
    viewportWidth < 768 || !sidebarDefaultOpen ? viewportWidth : viewportWidth - 256;
  Object.defineProperty(globalThis, "ResizeObserver", {
    configurable: true,
    value: class ResizeObserver {
      readonly #callback: ResizeObserverCallback;

      constructor(callback: ResizeObserverCallback) {
        this.#callback = callback;
      }

      disconnect(): void {}
      observe(target: Element): void {
        this.#callback(
          [
            {
              borderBoxSize: [],
              contentBoxSize: [],
              contentRect: {
                bottom: 0,
                height: 0,
                left: 0,
                right: workspaceWidth,
                toJSON: () => ({}),
                top: 0,
                width: workspaceWidth,
                x: 0,
                y: 0,
              },
              devicePixelContentBoxSize: [],
              target,
            },
          ],
          this,
        );
      }
      unobserve(): void {}
    },
  });
  Object.defineProperty(Element.prototype, "getAnimations", {
    configurable: true,
    value: () => [],
  });
  render(
    <SidebarProvider defaultOpen={sidebarDefaultOpen}>
      <Workspace
        actions={actions}
        browser={{
          activeRowElementId: undefined,
          browserStatusLocation: "Workspace · us-east-1",
          canRefreshEmptyState: false,
          emptyState: { description: pageOverride.status, kind: "prefix" },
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
