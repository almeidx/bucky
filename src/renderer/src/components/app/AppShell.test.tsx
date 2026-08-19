/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, render } from "@testing-library/react";
import type { ComponentProps, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetAppUi, setDraggingUpload } from "../../state/appUiStore.js";
import { AppShell } from "./AppShell.js";

const componentMocks = vi.hoisted(() => ({
  AppContextMenuLayer: vi.fn((props: { children?: ReactNode }) => props.children ?? null),
  AppOverlayLayer: vi.fn((props: unknown) => {
    void props;
    return null;
  }),
  Sidebar: vi.fn((props: unknown) => {
    void props;
    return null;
  }),
  UploadDropHint: vi.fn((props: unknown) => {
    void props;
    return null;
  }),
  AppWorkspace: vi.fn((props: unknown) => {
    void props;
    return null;
  }),
  useResponsiveAppSidebar: vi.fn(() => ({
    open: false,
    overlay: true,
    onOpenChange: vi.fn<(open: boolean) => void>(),
  })),
}));

vi.mock("../menus/AppContextMenuLayer.js", () => ({
  AppContextMenuLayer: componentMocks.AppContextMenuLayer,
}));

vi.mock("../chrome/Sidebar.js", () => ({
  Sidebar: componentMocks.Sidebar,
}));

vi.mock("../transfers/UploadDropHint.js", () => ({
  UploadDropHint: componentMocks.UploadDropHint,
}));

vi.mock("./AppWorkspace.js", () => ({
  AppWorkspace: componentMocks.AppWorkspace,
}));

vi.mock("./AppOverlayLayer.js", () => ({
  AppOverlayLayer: componentMocks.AppOverlayLayer,
}));

vi.mock("./useResponsiveAppSidebar.js", () => ({
  useResponsiveAppSidebar: componentMocks.useResponsiveAppSidebar,
}));

type AppShellProps = ComponentProps<typeof AppShell>;

describe("AppShell", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetAppUi();
    componentMocks.useResponsiveAppSidebar.mockReturnValue({
      open: false,
      overlay: true,
      onOpenChange: vi.fn<(open: boolean) => void>(),
    });
  });

  it("composes shell regions and attaches upload drag handlers", () => {
    const uploadHandlers: AppShellProps["uploadHandlers"] = {
      onDragLeave: vi.fn<NonNullable<AppShellProps["uploadHandlers"]["onDragLeave"]>>(),
      onDragOver: vi.fn<NonNullable<AppShellProps["uploadHandlers"]["onDragOver"]>>(),
      onDrop: vi.fn<NonNullable<AppShellProps["uploadHandlers"]["onDrop"]>>(),
    };
    const props: AppShellProps = {
      overlays: {} as AppShellProps["overlays"],
      sidebar: {} as AppShellProps["sidebar"],
      uploadHandlers,
      workspace: {} as AppShellProps["workspace"],
    };
    setDraggingUpload(true);

    const { container } = render(<AppShell {...props} />);

    const shell = container.querySelector('[data-slot="sidebar-wrapper"].app-shell');
    expect(shell).toBeInstanceOf(HTMLElement);
    expect(shell).toHaveClass("app-shell");
    expect(container.querySelector('main[data-slot="sidebar-inset"]')).toBeInstanceOf(HTMLElement);
    fireEvent.dragLeave(shell as HTMLElement);
    fireEvent.dragOver(shell as HTMLElement);
    fireEvent.drop(shell as HTMLElement);
    expect(uploadHandlers.onDragLeave).toHaveBeenCalledOnce();
    expect(uploadHandlers.onDragOver).toHaveBeenCalledOnce();
    expect(uploadHandlers.onDrop).toHaveBeenCalledOnce();
    expect(componentMocks.UploadDropHint.mock.calls[0]?.[0]).toEqual({ visible: true });
    expect(componentMocks.Sidebar.mock.calls[0]?.[0]).toEqual({
      ...props.sidebar,
      onBucketAuxClick: expect.any(Function),
      overlay: true,
    });
    expect(componentMocks.AppWorkspace.mock.calls[0]?.[0]).toEqual(props.workspace);
    expect(componentMocks.AppOverlayLayer.mock.calls[0]?.[0]).toEqual(props.overlays);
  });

  it("keeps the drop hint mounted hidden without adding shell appearance hooks", () => {
    const props: AppShellProps = {
      overlays: {} as AppShellProps["overlays"],
      sidebar: {} as AppShellProps["sidebar"],
      uploadHandlers: {},
      workspace: {} as AppShellProps["workspace"],
    };

    const { container } = render(<AppShell {...props} />);

    const shell = container.querySelector('[data-slot="sidebar-wrapper"].app-shell');
    expect(shell).toBeInstanceOf(HTMLElement);
    expect(shell).toHaveClass("app-shell");
    expect(componentMocks.UploadDropHint.mock.calls[0]?.[0]).toEqual({ visible: false });
  });

  it("dismisses only overlay navigation before bucket new-tab actions", async () => {
    const onOpenChange = vi.fn<(open: boolean) => void>();
    componentMocks.useResponsiveAppSidebar.mockReturnValue({
      open: true,
      overlay: true,
      onOpenChange,
    });
    const openBucketInNewTab = vi.fn<(bucket: string) => Promise<void>>(async () => undefined);
    const sidebar = {
      onBucketAuxClick: vi.fn(),
    } as unknown as AppShellProps["sidebar"];
    const props: AppShellProps = {
      overlays: {
        contextMenus: {
          openBucketInNewTab,
        },
      } as unknown as AppShellProps["overlays"],
      sidebar,
      uploadHandlers: {},
      workspace: {} as AppShellProps["workspace"],
    };

    render(<AppShell {...props} />);

    const layerProps = componentMocks.AppContextMenuLayer.mock.calls[0]?.[0] as
      | { openBucketInNewTab(bucket: string): void | Promise<void> }
      | undefined;
    await layerProps?.openBucketInNewTab("logs");
    const renderedSidebar = componentMocks.Sidebar.mock.calls[0]?.[0] as
      | AppShellProps["sidebar"]
      | undefined;
    renderedSidebar?.onBucketAuxClick("archive", { button: 1 } as never);
    renderedSidebar?.onBucketAuxClick("ignored", { button: 2 } as never);

    expect(openBucketInNewTab).toHaveBeenCalledWith("logs");
    expect(sidebar.onBucketAuxClick).toHaveBeenCalledTimes(2);
    expect(onOpenChange).toHaveBeenCalledTimes(2);
    expect(onOpenChange).toHaveBeenNthCalledWith(1, false);
    expect(onOpenChange).toHaveBeenNthCalledWith(2, false);
  });

  it("keeps docked navigation open during bucket new-tab actions", async () => {
    const onOpenChange = vi.fn<(open: boolean) => void>();
    componentMocks.useResponsiveAppSidebar.mockReturnValue({
      open: true,
      overlay: false,
      onOpenChange,
    });
    const openBucketInNewTab = vi.fn<(bucket: string) => Promise<void>>(async () => undefined);
    const sidebar = {
      onBucketAuxClick: vi.fn(),
    } as unknown as AppShellProps["sidebar"];
    const props: AppShellProps = {
      overlays: {
        contextMenus: {
          openBucketInNewTab,
        },
      } as unknown as AppShellProps["overlays"],
      sidebar,
      uploadHandlers: {},
      workspace: {} as AppShellProps["workspace"],
    };

    render(<AppShell {...props} />);

    const layerProps = componentMocks.AppContextMenuLayer.mock.calls[0]?.[0] as
      | { openBucketInNewTab(bucket: string): void | Promise<void> }
      | undefined;
    await layerProps?.openBucketInNewTab("logs");
    const renderedSidebar = componentMocks.Sidebar.mock.calls[0]?.[0] as
      | AppShellProps["sidebar"]
      | undefined;
    renderedSidebar?.onBucketAuxClick("archive", { button: 1 } as never);

    expect(openBucketInNewTab).toHaveBeenCalledWith("logs");
    expect(sidebar.onBucketAuxClick).toHaveBeenCalledOnce();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("clears context-menu state when navigation changes responsive surfaces", () => {
    const closeBucketContextMenu = vi.fn<() => void>();
    const closeContextMenu = vi.fn<() => void>();
    const closeWorkspaceContextMenu = vi.fn<() => void>();
    const onOpenChange = vi.fn<(open: boolean) => void>();
    componentMocks.useResponsiveAppSidebar.mockReturnValue({
      open: true,
      overlay: false,
      onOpenChange,
    });
    const props: AppShellProps = {
      overlays: {
        contextMenus: {
          closeBucketContextMenu,
          closeContextMenu,
          closeWorkspaceContextMenu,
        },
      } as unknown as AppShellProps["overlays"],
      sidebar: { onBucketAuxClick: vi.fn() } as unknown as AppShellProps["sidebar"],
      uploadHandlers: {},
      workspace: {} as AppShellProps["workspace"],
    };
    const { rerender } = render(<AppShell {...props} />);
    componentMocks.useResponsiveAppSidebar.mockReturnValue({
      open: false,
      overlay: true,
      onOpenChange,
    });

    rerender(<AppShell {...props} />);

    expect(closeBucketContextMenu).toHaveBeenCalledOnce();
    expect(closeContextMenu).toHaveBeenCalledOnce();
    expect(closeWorkspaceContextMenu).toHaveBeenCalledOnce();
  });
});
