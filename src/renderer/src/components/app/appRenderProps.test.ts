import { describe, expect, it, vi } from "vitest";
import { buildAppShellProps } from "./appRenderProps.js";
import type {
  AppShellProps,
  DiagnosticsProps,
  DialogProps,
  WorkspaceProps,
} from "./appRenderPropsTestTypes.js";
import { contextMenuProps, dialogProps } from "./appRenderPropsOverlayTestHelpers.js";
import { sidebarProps } from "./appRenderPropsSidebarTestHelpers.js";
import { appRefs } from "./appRenderPropsStateTestFixtures.js";

describe("app shell prop builder", () => {
  it("builds AppShell props from post-boot renderer state", () => {
    const refs = appRefs();
    const copyText = vi.fn<(label: string, value: string) => void>();
    const requestDownload = vi.fn<
      NonNullable<AppShellProps["overlays"]["preview"]>["requestDownload"]
    >(async () => undefined);
    const toggleTransferDrawer = vi.fn<() => Promise<void>>(async () => undefined);
    const uploadHandlers = {
      onDragLeave: vi.fn<NonNullable<AppShellProps["uploadHandlers"]["onDragLeave"]>>(),
      onDragOver: vi.fn<NonNullable<AppShellProps["uploadHandlers"]["onDragOver"]>>(),
      onDrop: vi.fn<NonNullable<AppShellProps["uploadHandlers"]["onDrop"]>>(),
    };
    const sidebarActions = sidebarProps();

    const props = buildAppShellProps({
      refs,
      actions: {
        contextMenus: contextMenuProps(),
        dialogs: { ...dialogProps(), copyText },
        diagnostics: {
          onSetOpen: vi.fn<DiagnosticsProps["onSetOpen"]>(async () => undefined),
          onVerboseLoggingChange: vi.fn<DiagnosticsProps["onVerboseLoggingChange"]>(
            async () => undefined,
          ),
        },
        palette: {
          setQuery: vi.fn<(value: string) => void>(),
          onClose: vi.fn<() => void>(),
          onAction: vi.fn<(value: string) => Promise<void>>(async () => undefined),
        },
        preview: {
          onCancel: vi.fn<() => void>(),
          onClose: vi.fn<() => void>(),
          requestDownload,
        },
        setDialog: vi.fn<DialogProps["setDialog"]>(),
        sidebar: sidebarActions,
        uploadHandlers,
        warnings: { onDismiss: vi.fn<(key: string) => void>() },
        workspace: {
          browser: {} as WorkspaceProps["actions"]["browser"],
          inspector: {} as WorkspaceProps["actions"]["inspector"],
          topBar: {} as WorkspaceProps["actions"]["topBar"],
          transferActivity: {} as WorkspaceProps["actions"]["transferActivity"],
          toggleTransferDrawer,
        },
      },
    });

    expect(props.uploadHandlers).toBe(uploadHandlers);
    expect(props.sidebar.onChooseBucket).toBe(sidebarActions.onChooseBucket);
    expect("activeConnection" in props.sidebar).toBe(false);
    expect("activeTab" in props.sidebar).toBe(false);
    expect(props.workspace.refs).toBe(refs);
    expect(props.workspace.firstRunActions.onCreateConnection).toBe(sidebarActions.onNewConnection);
    expect(props.workspace.firstRunActions.onImportConnections).toBe(
      props.overlays.dialogs.loadImportCandidates,
    );
    expect(props.workspace.actions.onDismissWarning).toBeDefined();
    expect("warnings" in props.workspace).toBe(false);
    expect("browser" in props.workspace).toBe(false);
    expect("inspector" in props.workspace).toBe(false);
    expect("layout" in props.workspace).toBe(false);
    expect("page" in props.workspace).toBe(false);
    expect("tab" in props.workspace).toBe(false);
    expect(props.overlays.palette).toMatchObject({
      setQuery: expect.any(Function),
      onClose: expect.any(Function),
      onAction: expect.any(Function),
    });
    expect(props.overlays.palette && "selectedRows" in props.overlays.palette).toBe(false);
    expect(props.overlays.palette && "tab" in props.overlays.palette).toBe(false);

    props.overlays.dialogs.copyPresignedUrl("https://example.test/presigned");
    expect(copyText).toHaveBeenCalledWith("Copy presigned URL", "https://example.test/presigned");

    props.overlays.preview.requestDownload();
    expect(requestDownload).toHaveBeenCalledOnce();

    props.workspace.actions.onToggleTransfers();
    expect(toggleTransferDrawer).toHaveBeenCalledOnce();
  });
});
