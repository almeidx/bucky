/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { closeContextMenus } from "../../state/contextMenuStore.js";
import { resetAppUi } from "../../state/appUiStore.js";
import { useAppContextMenuLayer } from "../menus/AppContextMenuLayer.js";
import { SidebarTrigger, useSidebar } from "../ui/sidebar.js";
import {
  contextMenuProps,
  diagnosticsProps,
  dialogProps,
} from "./appRenderPropsOverlayTestHelpers.js";
import { sidebarProps } from "./appRenderPropsSidebarTestHelpers.js";
import type { AppShellProps, ContextMenuProps } from "./appRenderPropsTestTypes.js";
import { APP_SIDEBAR_OVERLAY_QUERY } from "./useResponsiveAppSidebar.js";
import { AppShell } from "./AppShell.js";

vi.mock("../transfers/UploadDropHint.js", () => ({
  UploadDropHint: (): null => null,
}));

vi.mock("./AppOverlayLayer.js", () => ({
  AppOverlayLayer: (): null => null,
}));

vi.mock("../chrome/Sidebar.js", () => ({
  Sidebar: ({
    overlay,
    onBucketAuxClick,
  }: {
    overlay: boolean;
    onBucketAuxClick: AppShellProps["sidebar"]["onBucketAuxClick"];
  }): ReactElement => {
    const { open } = useSidebar();

    return (
      <div>
        <span data-testid="navigation-state">
          {`${overlay ? "overlay" : "docked"}:${open ? "open" : "closed"}`}
        </span>
        <SidebarTrigger />
        <button type="button" onAuxClick={(event) => onBucketAuxClick("archive", event)}>
          Bucket archive
        </button>
      </div>
    );
  },
}));

vi.mock("./AppWorkspace.js", () => ({
  AppWorkspace: (): ReactElement => {
    const { openBucketInNewTab } = useAppContextMenuLayer();

    return (
      <button type="button" onClick={() => void openBucketInNewTab("logs")}>
        Open logs in new tab
      </button>
    );
  },
}));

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
  resetAppUi();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: nativeMatchMedia,
  });
});

describe("AppShell", () => {
  it("dismisses only overlay navigation before bucket new-tab actions", async () => {
    mediaMatches = true;
    const openBucketInNewTab = vi.fn<ContextMenuProps["openBucketInNewTab"]>(async () => undefined);
    const props = shellProps({ openBucketInNewTab });
    const user = userEvent.setup();

    render(<AppShell {...props} />);

    expect(screen.getByTestId("navigation-state")).toHaveTextContent("overlay:closed");

    await user.click(screen.getByRole("button", { name: "Toggle Sidebar" }));
    expect(screen.getByTestId("navigation-state")).toHaveTextContent("overlay:open");

    await user.click(screen.getByRole("button", { name: "Open logs in new tab" }));

    expect(openBucketInNewTab).toHaveBeenCalledWith("logs");
    expect(screen.getByTestId("navigation-state")).toHaveTextContent("overlay:closed");

    await user.click(screen.getByRole("button", { name: "Toggle Sidebar" }));
    auxClickBucket(2);

    expect(screen.getByTestId("navigation-state")).toHaveTextContent("overlay:open");

    auxClickBucket(1);

    expect(screen.getByTestId("navigation-state")).toHaveTextContent("overlay:closed");
    expect(props.sidebar.onBucketAuxClick).toHaveBeenCalledTimes(2);
  });

  it("keeps docked navigation open during bucket new-tab actions", async () => {
    const openBucketInNewTab = vi.fn<ContextMenuProps["openBucketInNewTab"]>(async () => undefined);
    const props = shellProps({ openBucketInNewTab });
    const user = userEvent.setup();

    render(<AppShell {...props} />);

    expect(screen.getByTestId("navigation-state")).toHaveTextContent("docked:open");

    await user.click(screen.getByRole("button", { name: "Open logs in new tab" }));
    auxClickBucket(1);

    expect(openBucketInNewTab).toHaveBeenCalledWith("logs");
    expect(props.sidebar.onBucketAuxClick).toHaveBeenCalledOnce();
    expect(screen.getByTestId("navigation-state")).toHaveTextContent("docked:open");
  });

  it("clears context-menu state when navigation changes responsive surfaces", () => {
    const props = shellProps();

    render(<AppShell {...props} />);
    resizeSidebar(true);

    expect(screen.getByTestId("navigation-state")).toHaveTextContent("overlay:closed");
    expect(props.overlays.contextMenus.closeBucketContextMenu).toHaveBeenCalledOnce();
    expect(props.overlays.contextMenus.closeContextMenu).toHaveBeenCalledOnce();
    expect(props.overlays.contextMenus.closeWorkspaceContextMenu).toHaveBeenCalledOnce();
  });
});

function auxClickBucket(button: number): void {
  fireEvent(
    screen.getByRole("button", { name: "Bucket archive" }),
    new MouseEvent("auxclick", { bubbles: true, cancelable: true, button }),
  );
}

function shellProps(contextMenus: Partial<ContextMenuProps> = {}): AppShellProps {
  return {
    overlays: {
      contextMenus: { ...contextMenuProps(), ...contextMenus },
      diagnostics: diagnosticsProps(),
      dialogs: dialogProps(),
      palette: {
        setQuery: vi.fn<(value: string) => void>(),
        onClose: vi.fn<() => void>(),
        onAction: vi.fn<(value: string) => Promise<void>>(async () => undefined),
      },
      preview: {
        onCancel: vi.fn<() => void>(),
        onClose: vi.fn<() => void>(),
        requestDownload:
          vi.fn<NonNullable<AppShellProps["overlays"]["preview"]>["requestDownload"]>(),
      },
    },
    sidebar: sidebarProps(),
    uploadHandlers: {},
    workspace: {} as AppShellProps["workspace"],
  };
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
      return query === APP_SIDEBAR_OVERLAY_QUERY ? mediaMatches : false;
    },
    media: query,
    onchange: null,
    removeEventListener: ((_type: string, listener: EventListenerOrEventListenerObject) => {
      mediaListeners.delete(listener as (event: MediaQueryListEvent) => void);
    }) as MediaQueryList["removeEventListener"],
    removeListener: vi.fn<MediaQueryList["removeListener"]>(),
  };
}
