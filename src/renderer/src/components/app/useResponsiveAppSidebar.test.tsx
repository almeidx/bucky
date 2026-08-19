/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  closeContextMenus,
  contextMenuStore,
  showBucketContextMenu,
} from "../../state/contextMenuStore.js";
import { bucketMenu } from "../menus/contextMenuTestFixtures.js";
import { SidebarProvider, SidebarTrigger } from "../ui/sidebar.js";
import { APP_SIDEBAR_OVERLAY_QUERY, useResponsiveAppSidebar } from "./useResponsiveAppSidebar.js";

const nativeMatchMedia = window.matchMedia;
let mediaMatches = false;
let mediaListeners = new Set<(event: MediaQueryListEvent) => void>();

beforeEach(() => {
  mediaMatches = false;
  mediaListeners = new Set();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: vi.fn<(query: string) => MediaQueryList>((query) => mediaQueryList(query)),
  });
});

afterEach(() => {
  cleanup();
  closeContextMenus();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: nativeMatchMedia,
  });
});

describe("responsive app sidebar", () => {
  it("starts closed as an overlay at supported narrow widths", async () => {
    mediaMatches = true;
    const user = userEvent.setup();

    render(<ResponsiveSidebarHarness />);

    expect(screen.getByTestId("sidebar-layout")).toHaveTextContent("overlay:closed");
    expect(window.matchMedia).toHaveBeenCalledWith(APP_SIDEBAR_OVERLAY_QUERY);

    await user.click(screen.getByRole("button", { name: "Toggle Sidebar" }));

    expect(screen.getByTestId("sidebar-layout")).toHaveTextContent("overlay:open");
  });

  it("hands sidebar focus to the persistent trigger and preserves docked preference", async () => {
    const user = userEvent.setup();
    render(<ResponsiveSidebarHarness />);
    const trigger = screen.getByRole("button", { name: "Toggle Sidebar" });

    screen.getByRole("button", { name: "Docked navigation target" }).focus();
    resizeSidebar(true);

    expect(screen.getByTestId("sidebar-layout")).toHaveTextContent("overlay:closed");
    expect(trigger).toHaveFocus();

    await user.click(trigger);
    screen.getByRole("button", { name: "Overlay navigation target" }).focus();
    resizeSidebar(false);

    expect(screen.getByTestId("sidebar-layout")).toHaveTextContent("docked:open");
    expect(trigger).toHaveFocus();

    await user.click(trigger);
    expect(screen.getByTestId("sidebar-layout")).toHaveTextContent("docked:closed");
    resizeSidebar(true);
    resizeSidebar(false);
    expect(screen.getByTestId("sidebar-layout")).toHaveTextContent("docked:closed");
  });

  it("closes target-owned bucket menus before swapping sidebar surfaces", () => {
    render(<ResponsiveSidebarHarness />);
    const trigger = screen.getByRole("button", { name: "Toggle Sidebar" });
    act(() => {
      showBucketContextMenu({ ...bucketMenu(), triggerId: "example-backups" });
    });

    resizeSidebar(true);

    expect(contextMenuStore.state.bucketContextMenu).toBeUndefined();
    expect(screen.getByTestId("sidebar-layout")).toHaveTextContent("overlay:closed");
    expect(trigger).toHaveFocus();
  });
});

function ResponsiveSidebarHarness() {
  const layout = useResponsiveAppSidebar();
  const mode = layout.overlay ? "overlay" : "docked";

  return (
    <SidebarProvider open={layout.open} onOpenChange={layout.onOpenChange}>
      <span data-testid="sidebar-layout">
        {mode}:{layout.open ? "open" : "closed"}
      </span>
      <SidebarTrigger />
      <div data-workspace-sidebar-surface={mode} key={mode}>
        <button type="button">{layout.overlay ? "Overlay" : "Docked"} navigation target</button>
      </div>
    </SidebarProvider>
  );
}

function resizeSidebar(overlay: boolean): void {
  mediaMatches = overlay;
  act(() => {
    const event = { matches: overlay } as MediaQueryListEvent;
    for (const listener of mediaListeners) {
      listener(event);
    }
  });
}

function mediaQueryList(query: string): MediaQueryList {
  return {
    addEventListener: ((_type: string, listener: EventListenerOrEventListenerObject) => {
      mediaListeners.add(listener as (event: MediaQueryListEvent) => void);
    }) as MediaQueryList["addEventListener"],
    addListener: vi.fn<MediaQueryList["addListener"]>(),
    dispatchEvent: vi.fn<MediaQueryList["dispatchEvent"]>(() => true),
    get matches() {
      return mediaMatches;
    },
    media: query,
    onchange: null,
    removeEventListener: ((_type: string, listener: EventListenerOrEventListenerObject) => {
      mediaListeners.delete(listener as (event: MediaQueryListEvent) => void);
    }) as MediaQueryList["removeEventListener"],
    removeListener: vi.fn<MediaQueryList["removeListener"]>(),
  };
}
