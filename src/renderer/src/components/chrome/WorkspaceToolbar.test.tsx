/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LoadAllReason } from "../../app/load-all/loadAllTypes.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import { setThemeMode, themeModeStore } from "../../state/themeModeStore.js";
import { page, tab } from "../workspace/workspaceFlowTestFixtures.js";
import { TooltipProvider } from "../ui/tooltip.js";
import { WorkspaceToolbar } from "./WorkspaceToolbar.js";
import { WorkspaceToolbarActionsMenu } from "./WorkspaceToolbarActionsMenu.js";
import { WorkspaceToolbarLoadStatus } from "./WorkspaceToolbarLoadStatus.js";
import { WorkspaceToolbarNavigationControls } from "./WorkspaceToolbarNavigationControls.js";
import { WorkspaceToolbarViewControls } from "./WorkspaceToolbarViewControls.js";
import { WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH } from "./useWorkspaceToolbarLayout.js";
import type {
  WorkspaceToolbarModel,
  WorkspaceToolbarRefreshButtonModel,
} from "./workspaceToolbarModel.js";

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
  setThemeMode("system");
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
    expect(screen.getByRole("button", { name: "Refresh objects" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New Folder" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New Text File" })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "More workspace actions" }),
    ).not.toBeInTheDocument();
  });

  it("hands direct-control focus to the compact menu anchor and back to a visible action", async () => {
    renderToolbar();
    const transferToggle = screen.getByRole("button", { name: "Show activity" });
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
    expect(screen.queryByRole("button", { name: "Show activity" })).not.toBeInTheDocument();

    resizeToolbar(WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH + 20);

    expect(screen.getByRole("toolbar", { name: "Object browser" })).toHaveAttribute(
      "data-layout",
      "wide",
    );
    expect(screen.getByRole("button", { name: "Refresh objects" })).toHaveFocus();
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
    const transfers = await screen.findByRole("menuitemcheckbox", { name: "Activity" });
    transfers.focus();
    expect(transfers).toHaveFocus();

    resizeToolbar(WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH + 20);

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Show activity" })).toHaveFocus(),
    );
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});

describe("WorkspaceToolbarNavigationControls", () => {
  it("keeps disabled tooltip triggers focusable, inert, and grouped as direct buttons", async () => {
    const handlers = toolbarHandlers();
    const user = userEvent.setup();

    renderNavigationControls(handlers);

    const group = screen.getByRole("group", { name: "Browser navigation" });
    const groupedButtons = within(group).getAllByRole("button");
    expect(groupedButtons).toHaveLength(3);
    for (const button of groupedButtons) {
      expect(button.parentElement).toBe(group);
      expect(button).toHaveAttribute("aria-disabled", "true");
      expect(button).not.toHaveAttribute("disabled");
      expect(button).toHaveAttribute("data-slot", "button");
      expect(button).toHaveClass("aria-disabled:opacity-50");
    }

    const back = screen.getByRole("button", { name: "Back" });
    await user.hover(back);
    expect(
      await screen.findByText("Back", { selector: '[data-slot="tooltip-content"]' }),
    ).toBeVisible();
    await user.unhover(back);
    await waitFor(() =>
      expect(
        screen.queryByText("Back", { selector: '[data-slot="tooltip-content"]' }),
      ).not.toBeInTheDocument(),
    );

    back.focus();
    expect(back).toHaveFocus();
    expect(
      await screen.findByText("Back", { selector: '[data-slot="tooltip-content"]' }),
    ).toBeVisible();

    await user.click(back);
    back.focus();
    await user.keyboard("{Enter} ");
    await user.click(screen.getByRole("button", { name: "Up" }));
    await user.click(screen.getByRole("button", { name: "Upload files or folders" }));
    await user.click(screen.getByRole("button", { name: "New Folder" }));
    await user.click(screen.getByRole("button", { name: "New Text File" }));
    expect(handlers.onNavigateHistory).not.toHaveBeenCalled();
    expect(handlers.onNavigateUp).not.toHaveBeenCalled();
    expect(handlers.onUpload).not.toHaveBeenCalled();
    expect(handlers.onNewFolder).not.toHaveBeenCalled();
    expect(handlers.onNewTextFile).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Refresh objects" }));
    expect(handlers.onRefresh).toHaveBeenCalledOnce();
  });
});

describe("WorkspaceToolbar refresh cancellation", () => {
  it("keeps the focused pending action operable as cancel", async () => {
    const handlers = toolbarHandlers();
    const user = userEvent.setup();
    renderNavigationControls(handlers, { refreshButton: refreshButton(true) });

    const refresh = screen.getByRole("button", { name: "Cancel refresh" });
    refresh.focus();
    expect(refresh).toHaveFocus();
    expect(await screen.findByText("Cancel refresh")).toBeVisible();
    await user.keyboard("{Enter}");

    expect(handlers.onRefresh).toHaveBeenCalledOnce();
  });
});

describe("WorkspaceToolbarViewControls", () => {
  it("groups the independently controlled workspace view toggles", async () => {
    const handlers = toolbarHandlers();
    const user = userEvent.setup();

    renderViewControls(handlers, { inspectorButton: toggleButton("Toggle inspector", true) });

    const group = screen.getByRole("group", { name: "Workspace views" });
    const inspector = screen.getByRole("button", { name: "Toggle inspector" });
    const transfers = screen.getByRole("button", { name: "Show activity" });
    const diagnostics = screen.getByRole("button", { name: "Open diagnostics" });
    expect(group).toContainElement(inspector);
    expect(group).toContainElement(transfers);
    expect(group).not.toContainElement(diagnostics);
    expect(inspector).toHaveAttribute("aria-pressed", "true");
    expect(transfers).toHaveAttribute("aria-pressed", "false");
    expect(transfers).toHaveAttribute("aria-controls", "workspace-activity");

    await user.click(inspector);
    await user.click(transfers);
    await user.click(diagnostics);

    expect(handlers.onToggleInspector).toHaveBeenCalledOnce();
    expect(handlers.onToggleTransfers).toHaveBeenCalledOnce();
    expect(handlers.onOpenDiagnostics).toHaveBeenCalledOnce();
  });

  it("preserves each view control's disabled state", async () => {
    const handlers = toolbarHandlers();
    const user = userEvent.setup();

    renderViewControls(handlers, {
      inspectorButton: toggleButton("Toggle inspector", false, true),
    });

    const inspector = screen.getByRole("button", { name: "Toggle inspector" });
    const transfers = screen.getByRole("button", { name: "Show activity" });
    expect(inspector).toBeDisabled();
    expect(transfers).toBeEnabled();

    await user.click(inspector);
    await user.click(transfers);

    expect(handlers.onToggleInspector).not.toHaveBeenCalled();
    expect(handlers.onToggleTransfers).toHaveBeenCalledOnce();
  });
});

describe("WorkspaceToolbarLoadStatus", () => {
  it("renders the shadcn load action without changing its request reason", async () => {
    const onRequestLoadAll = vi.fn<(reason: LoadAllReason) => void>();
    const user = userEvent.setup();

    render(
      <TooltipProvider>
        <WorkspaceToolbarLoadStatus
          filterText=""
          onCancelLoadAll={vi.fn()}
          onRequestLoadAll={onRequestLoadAll}
          page={objectPage({ fullyLoaded: false, isTruncated: true })}
        />
      </TooltipProvider>,
    );

    const loadAll = screen.getByRole("button", { name: "Load all rows" });
    expect(loadAll).not.toHaveAttribute("title");

    await user.click(loadAll);

    expect(onRequestLoadAll).toHaveBeenCalledWith("manual");
  });
});

describe("WorkspaceToolbarActionsMenu", () => {
  it("composes compact actions and panel toggles without duplicate controls", async () => {
    const handlers = toolbarHandlers();
    const user = userEvent.setup();

    renderActionsMenu(handlers, { inspectorButton: menuButton(true) });

    const trigger = screen.getByRole("button", { name: "More workspace actions" });
    expect(trigger).toHaveAttribute("data-workspace-activity-control");
    expect(trigger).toHaveAttribute("data-workspace-transfer-toggle");
    await openActionsMenu(user, trigger);

    expect(screen.getAllByText(/Workspace (actions|panels)/u)).toHaveLength(2);
    expect(screen.getByRole("menuitemcheckbox", { name: "Inspector" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(screen.getByRole("menuitemcheckbox", { name: "Activity" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    expect(screen.getByRole("menuitem", { name: "Theme: System" })).toBeInTheDocument();

    await user.click(screen.getByRole("menuitemcheckbox", { name: "Activity" }));
    expect(handlers.onToggleTransfers).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    await openActionsMenu(user, trigger);
    await user.click(screen.getByRole("menuitem", { name: "Upload files or folders" }));
    expect(handlers.onUpload).toHaveBeenCalledOnce();

    await openActionsMenu(user, trigger);
    await user.click(screen.getByRole("menuitem", { name: "New Folder" }));
    expect(handlers.onNewFolder).toHaveBeenCalledOnce();

    await openActionsMenu(user, trigger);
    await user.click(screen.getByRole("menuitem", { name: "New Text File" }));
    expect(handlers.onNewTextFile).toHaveBeenCalledOnce();

    await openActionsMenu(user, trigger);
    await user.click(screen.getByRole("menuitem", { name: "Diagnostics" }));
    expect(handlers.onOpenDiagnostics).toHaveBeenCalledOnce();

    await openActionsMenu(user, trigger);
    await user.click(screen.getByRole("menuitemcheckbox", { name: "Inspector" }));
    expect(handlers.onToggleInspector).toHaveBeenCalledOnce();
  });

  it("preserves the upload action's disabled state", async () => {
    const user = userEvent.setup();

    renderActionsMenu(toolbarHandlers(), {
      createButton: menuButton(false, true),
      uploadButton: menuButton(false, true),
    });

    const trigger = screen.getByRole("button", { name: "More workspace actions" });
    await openActionsMenu(user, trigger);

    expect(screen.getByRole("menuitem", { name: "Upload files or folders" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.getByRole("menuitem", { name: "New Folder" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.getByRole("menuitem", { name: "New Text File" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("shows the current compact theme and selects a concise submenu choice", async () => {
    const user = userEvent.setup();

    renderActionsMenu(toolbarHandlers());

    const trigger = screen.getByRole("button", { name: "More workspace actions" });
    await openActionsMenu(user, trigger);
    const themeSubmenu = screen.getByRole("menuitem", { name: "Theme: System" });
    themeSubmenu.focus();
    await user.keyboard("{ArrowRight}");

    const systemItem = await screen.findByRole("menuitemradio", { name: "System" });
    expect(systemItem).toHaveAttribute("aria-checked", "true");
    expect(systemItem).toHaveAccessibleDescription("Match your operating system");
    expect(screen.getByText("Match your operating system")).toHaveClass("sr-only");
    await user.click(screen.getByRole("menuitemradio", { name: "Dark" }));

    expect(themeModeStore.state).toBe("dark");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});

interface ToolbarHandlers {
  onNavigateHistory: ReturnType<typeof vi.fn<(direction: "back" | "forward") => void>>;
  onNavigateUp: ReturnType<typeof vi.fn<() => void>>;
  onNewFolder: ReturnType<typeof vi.fn<() => void>>;
  onNewTextFile: ReturnType<typeof vi.fn<() => void>>;
  onOpenDiagnostics: ReturnType<typeof vi.fn<() => void>>;
  onRefresh: ReturnType<typeof vi.fn<() => void>>;
  onToggleInspector: ReturnType<typeof vi.fn<() => void>>;
  onToggleTransfers: ReturnType<typeof vi.fn<() => void>>;
  onUpload: ReturnType<typeof vi.fn<() => void>>;
}

function toolbarHandlers(): ToolbarHandlers {
  return {
    onNavigateHistory: vi.fn<(direction: "back" | "forward") => void>(),
    onNavigateUp: vi.fn<() => void>(),
    onNewFolder: vi.fn<() => void>(),
    onNewTextFile: vi.fn<() => void>(),
    onOpenDiagnostics: vi.fn<() => void>(),
    onRefresh: vi.fn<() => void>(),
    onToggleInspector: vi.fn<() => void>(),
    onToggleTransfers: vi.fn<() => void>(),
    onUpload: vi.fn<() => void>(),
  };
}

function renderNavigationControls(
  handlers: ToolbarHandlers,
  model: Partial<WorkspaceToolbarModel> = {},
): void {
  render(
    <TooltipProvider>
      <WorkspaceToolbarNavigationControls
        model={{
          backButton: disabledButton("Back"),
          createButton: disabledButton("Create object"),
          forwardButton: disabledButton("Forward"),
          refreshButton: refreshButton(false),
          upButton: disabledButton("Up"),
          uploadButton: disabledButton("Upload files or folders"),
          ...model,
        }}
        onNavigateHistory={handlers.onNavigateHistory}
        onNavigateUp={handlers.onNavigateUp}
        onNewFolder={handlers.onNewFolder}
        onNewTextFile={handlers.onNewTextFile}
        onRefresh={handlers.onRefresh}
        onUpload={handlers.onUpload}
      />
    </TooltipProvider>,
  );
}

function renderViewControls(
  handlers: ToolbarHandlers,
  model: Partial<WorkspaceToolbarModel> = {},
): void {
  render(
    <TooltipProvider>
      <WorkspaceToolbarViewControls
        model={{
          inspectorButton: toggleButton("Toggle inspector", false),
          transferButton: toggleButton("Show activity", false),
          ...model,
        }}
        onOpenDiagnostics={handlers.onOpenDiagnostics}
        onToggleInspector={handlers.onToggleInspector}
        onToggleTransfers={handlers.onToggleTransfers}
      />
    </TooltipProvider>,
  );
}

function renderActionsMenu(
  handlers: ToolbarHandlers,
  model: Partial<WorkspaceToolbarModel> = {},
): void {
  render(
    <WorkspaceToolbarActionsMenu
      model={{
        createButton: menuButton(false),
        inspectorButton: menuButton(false),
        transferButton: menuButton(false),
        uploadButton: menuButton(false),
        ...model,
      }}
      onOpenDiagnostics={handlers.onOpenDiagnostics}
      onNewFolder={handlers.onNewFolder}
      onNewTextFile={handlers.onNewTextFile}
      onToggleInspector={handlers.onToggleInspector}
      onToggleTransfers={handlers.onToggleTransfers}
      onUpload={handlers.onUpload}
    />,
  );
}

function renderToolbar(): void {
  render(
    <TooltipProvider>
      <WorkspaceToolbar
        activeTab={tab}
        inspectorOpen
        page={page}
        transferDrawerOpen={false}
        onCancelLoadAll={vi.fn()}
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

async function openActionsMenu(
  user: ReturnType<typeof userEvent.setup>,
  trigger: HTMLElement,
): Promise<void> {
  trigger.focus();
  await user.keyboard("{ArrowDown}");
}

function disabledButton(label: string) {
  return { ariaLabel: label, disabled: true, tooltip: label };
}

function refreshButton(busy: boolean): WorkspaceToolbarRefreshButtonModel {
  return {
    ariaLabel: busy ? "Cancel refresh" : "Refresh objects",
    busy,
    cancelable: busy,
    disabled: false,
    tooltip: busy ? "Cancel refresh" : "Refresh objects",
  };
}

function toggleButton(label: string, pressed: boolean, disabled = false) {
  return { ariaLabel: label, disabled, pressed, tooltip: label };
}

function menuButton(pressed: boolean, disabled = false) {
  return { ariaLabel: "Action", disabled, pressed, tooltip: "Action" };
}

function objectPage(patch: Partial<ObjectPageState> = {}): ObjectPageState {
  return {
    fullyLoaded: true,
    isTruncated: false,
    loading: false,
    rows: [
      {
        displayName: "item.txt",
        id: "object:item.txt",
        key: "item.txt",
        type: "object",
      },
    ],
    status: "End of prefix.",
    ...patch,
  };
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
