/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page, tab } from "../workspace/workspaceFlowTestFixtures.js";
import { TooltipProvider } from "../ui/tooltip.js";
import { WorkspaceToolbar } from "./WorkspaceToolbar.js";
import { WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH } from "./useWorkspaceToolbarLayout.js";

const nativeGetBoundingClientRect = Element.prototype.getBoundingClientRect;
const nativeMatchMedia = window.matchMedia;
const NativeResizeObserver = globalThis.ResizeObserver;

let initialViewportWide = true;
let toolbarWidth = WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH + 40;
let resizeObservers: TestResizeObserver[] = [];

beforeEach(() => {
  initialViewportWide = true;
  toolbarWidth = WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH + 40;
  resizeObservers = [];
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn<(query: string) => MediaQueryList>((query) => ({
      addEventListener: vi.fn<MediaQueryList["addEventListener"]>(),
      addListener: vi.fn<MediaQueryList["addListener"]>(),
      dispatchEvent: vi.fn<MediaQueryList["dispatchEvent"]>(() => true),
      matches: query === "(min-width: 1280px)" && initialViewportWide,
      media: query,
      onchange: null,
      removeEventListener: vi.fn<MediaQueryList["removeEventListener"]>(),
      removeListener: vi.fn<MediaQueryList["removeListener"]>(),
    })),
  });
  Object.defineProperty(Element.prototype, "getBoundingClientRect", {
    configurable: true,
    value(this: Element): DOMRect {
      if (this.getAttribute("role") === "toolbar") {
        return new DOMRect(0, 0, toolbarWidth, 64);
      }
      return nativeGetBoundingClientRect.call(this);
    },
  });
  Object.defineProperty(globalThis, "ResizeObserver", {
    configurable: true,
    value: TestResizeObserver,
  });
});

afterEach(() => {
  cleanup();
  Object.defineProperty(Element.prototype, "getBoundingClientRect", {
    configurable: true,
    value: nativeGetBoundingClientRect,
  });
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: nativeMatchMedia,
  });
  Object.defineProperty(globalThis, "ResizeObserver", {
    configurable: true,
    value: NativeResizeObserver,
  });
});

describe("WorkspaceToolbar responsive focus", () => {
  it("uses the measured toolbar width before the first observer notification", () => {
    initialViewportWide = false;
    toolbarWidth = WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH + 40;

    renderToolbar();

    expect(screen.getByRole("toolbar", { name: "Object browser" })).toHaveAttribute(
      "data-layout",
      "wide",
    );
    expect(screen.getByRole("button", { name: "Refresh" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New Folder" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New Text File" })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "More workspace actions" }),
    ).not.toBeInTheDocument();
  });

  it("hands direct-control focus to the compact menu anchor and back to a visible action", async () => {
    renderToolbar();
    const transferToggle = screen.getByRole("button", { name: "Toggle transfers" });
    transferToggle.focus();

    resizeToolbar(WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH - 20);

    const compactTrigger = screen.getByRole("button", { name: "More workspace actions" });
    expect(screen.getByRole("toolbar", { name: "Object browser" })).toHaveAttribute(
      "data-layout",
      "compact",
    );
    expect(compactTrigger).toHaveFocus();
    expect(compactTrigger).toHaveAttribute("data-workspace-transfer-toggle");
    expect(screen.queryByRole("button", { name: "New Folder" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "New Text File" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Toggle transfers" })).not.toBeInTheDocument();

    resizeToolbar(WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH + 20);

    expect(screen.getByRole("toolbar", { name: "Object browser" })).toHaveAttribute(
      "data-layout",
      "wide",
    );
    expect(screen.getByRole("button", { name: "Refresh" })).toHaveFocus();
    expect(
      screen.queryByRole("button", { name: "More workspace actions" }),
    ).not.toBeInTheDocument();
  });

  it("restores a focused compact menu action to its matching wide control", async () => {
    toolbarWidth = WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH - 20;
    initialViewportWide = false;
    const user = userEvent.setup();
    renderToolbar();

    const compactTrigger = screen.getByRole("button", { name: "More workspace actions" });
    compactTrigger.focus();
    await user.keyboard("{ArrowDown}");
    const transfers = await screen.findByRole("menuitemcheckbox", { name: "Transfers" });
    transfers.focus();
    expect(transfers).toHaveFocus();

    resizeToolbar(WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH + 20);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Toggle transfers" })).toHaveFocus(),
    );
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});

function renderToolbar(): void {
  render(
    <TooltipProvider>
      <WorkspaceToolbar
        activeTab={tab}
        inspectorOpen
        page={page}
        transferDrawerOpen={false}
        visibleRowCount={page.rows.length}
        onFilterTextChange={vi.fn()}
        onNavigateHistory={vi.fn()}
        onNavigateUp={vi.fn()}
        onNewFolder={vi.fn()}
        onNewTextFile={vi.fn()}
        onOpenDiagnostics={vi.fn()}
        onPathSubmit={vi.fn(async () => undefined)}
        onRefresh={vi.fn()}
        onRequestLoadAll={vi.fn()}
        onToggleInspector={vi.fn()}
        onToggleTransfers={vi.fn()}
        onUpload={vi.fn()}
      />
    </TooltipProvider>,
  );
}

function resizeToolbar(width: number): void {
  toolbarWidth = width;
  act(() => {
    for (const observer of resizeObservers) {
      observer.resizeToolbar(width);
    }
  });
}

class TestResizeObserver implements ResizeObserver {
  readonly #callback: ResizeObserverCallback;
  readonly #targets = new Set<Element>();

  constructor(callback: ResizeObserverCallback) {
    this.#callback = callback;
    resizeObservers.push(this);
  }

  disconnect(): void {
    this.#targets.clear();
  }

  observe(target: Element): void {
    this.#targets.add(target);
  }

  unobserve(target: Element): void {
    this.#targets.delete(target);
  }

  resizeToolbar(width: number): void {
    const toolbar = [...this.#targets].find((target) => target.getAttribute("role") === "toolbar");
    if (!toolbar) {
      return;
    }
    this.#callback([resizeObserverEntry(toolbar, width)], this);
  }
}

function resizeObserverEntry(target: Element, width: number): ResizeObserverEntry {
  return {
    borderBoxSize: [],
    contentBoxSize: [],
    contentRect: new DOMRect(0, 0, width, 64),
    devicePixelContentBoxSize: [],
    target,
  };
}
