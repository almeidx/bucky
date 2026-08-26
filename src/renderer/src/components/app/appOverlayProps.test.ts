import { describe, expect, it, vi } from "vitest";
import { buildAppOverlayProps } from "./appRenderProps.js";
import type { ContextMenuProps, OverlayProps } from "./appRenderPropsTestTypes.js";
import {
  contextMenuProps,
  diagnosticsProps,
  dialogProps,
} from "./appRenderPropsOverlayTestHelpers.js";

describe("app overlay prop builder", () => {
  it("maps context-menu copy commands through rename copy mode", () => {
    const openRenameDialog = vi.fn<OverlayProps["contextMenus"]["openRenameDialog"]>();
    const props = buildAppOverlayProps({
      contextMenus: { ...contextMenuProps(), openRenameDialog },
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
        requestDownload: vi.fn<NonNullable<OverlayProps["preview"]>["requestDownload"]>(),
      },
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
});
