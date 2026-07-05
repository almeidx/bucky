import { describe, expect, it, vi } from "vitest";
import { buildAppOverlayProps } from "./appOverlayProps.js";
import type { ContextMenuProps, OverlayProps } from "./appRenderPropsTestHelpers.js";
import { contextMenuProps, diagnosticsProps, dialogProps } from "./appRenderPropsTestHelpers.js";

describe("app overlay prop builder", () => {
  it("passes palette wrapper props while keeping preview wrapper props", () => {
    const preview = previewProps();
    const palette = paletteProps();
    const props = buildAppOverlayProps({
      contextMenus: contextMenuProps(),
      diagnostics: diagnosticsProps(),
      dialogs: dialogProps(),
      palette,
      preview,
    });

    expect(props.palette).toBe(palette);
    expect(props.preview).toBe(preview);
  });

  it("maps context-menu copy commands through rename copy mode", () => {
    const openRenameDialog = vi.fn<OverlayProps["contextMenus"]["openRenameDialog"]>();
    const props = buildAppOverlayProps({
      contextMenus: { ...contextMenuProps(), openRenameDialog },
      diagnostics: diagnosticsProps(),
      dialogs: dialogProps(),
      palette: paletteProps(),
      preview: previewProps(),
    });
    const rows: Parameters<ContextMenuProps["openCopyDialog"]>[0] = [];
    const source = {
      bucket: "demo-bucket",
      connectionId: "connection-1",
      prefix: "",
      tabId: "tab-1",
    } as Parameters<ContextMenuProps["openCopyDialog"]>[1];

    props.contextMenus.openCopyDialog(rows, source);

    expect(openRenameDialog).toHaveBeenCalledWith(rows, source, "copy");
  });

  it("maps palette props", () => {
    const setQuery = vi.fn<(value: string) => void>();
    const onClose = vi.fn<() => void>();
    const onAction = vi.fn<(value: string) => Promise<void>>(async () => undefined);
    const palette = paletteProps({
      setQuery,
      onClose,
      onAction,
    });

    const props = buildAppOverlayProps({
      contextMenus: contextMenuProps(),
      diagnostics: diagnosticsProps(),
      dialogs: dialogProps(),
      palette,
      preview: previewProps(),
    });

    expect(props.palette).toEqual({
      setQuery,
      onClose,
      onAction,
    });
  });

  it("maps preview wrapper actions", () => {
    const onCancel = vi.fn<() => void>();
    const onClose = vi.fn<() => void>();
    const requestDownload = vi.fn<() => Promise<void>>(async () => undefined);

    const props = buildAppOverlayProps({
      contextMenus: contextMenuProps(),
      diagnostics: diagnosticsProps(),
      dialogs: dialogProps(),
      palette: paletteProps(),
      preview: {
        onCancel,
        onClose,
        requestDownload,
      },
    });

    expect(props.preview).toEqual({ onCancel, onClose, requestDownload });
    props.preview.requestDownload();
    expect(requestDownload).toHaveBeenCalledOnce();
  });
});

function paletteProps(overrides: Partial<OverlayProps["palette"]> = {}): OverlayProps["palette"] {
  return {
    setQuery: vi.fn<(value: string) => void>(),
    onClose: vi.fn<() => void>(),
    onAction: vi.fn<(value: string) => Promise<void>>(async () => undefined),
    ...overrides,
  };
}

function previewProps(): OverlayProps["preview"] {
  return {
    onCancel: vi.fn<() => void>(),
    onClose: vi.fn<() => void>(),
    requestDownload: vi.fn<() => void>(),
  };
}
