/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, render } from "@testing-library/react";
import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetAppUi, setDraggingUpload } from "../../state/appUiStore.js";
import { AppShell } from "./AppShell.js";

const componentMocks = vi.hoisted(() => ({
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

type AppShellProps = ComponentProps<typeof AppShell>;

describe("AppShell", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetAppUi();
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
});
