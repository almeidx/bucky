import type { ComponentProps, RefObject } from "react";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import type { AppShell } from "./AppShell.js";

export type AppShellProps = ComponentProps<typeof AppShell>;
export type AppShellWorkspaceProps = AppShellProps["workspace"];
export type AppShellOverlayProps = AppShellProps["overlays"];
export type AppShellDialogProps = AppShellOverlayProps["dialogs"];
type AppShellContextMenuProps = AppShellOverlayProps["contextMenus"];

type DialogActions = Pick<
  AppShellDialogProps,
  | "saveConnection"
  | "confirmCreateObject"
  | "confirmDelete"
  | "confirmRename"
  | "confirmTags"
  | "confirmMetadata"
  | "confirmPresign"
  | "chooseDownloadFileDestination"
  | "chooseDownloadDestination"
  | "confirmDownload"
  | "confirmUpload"
  | "confirmLoadAll"
  | "confirmRowSoftCeiling"
  | "confirmRegionAdoption"
  | "confirmRemoveConnection"
  | "confirmDeleteBucket"
  | "importCandidate"
  | "loadImportCandidates"
  | "saveManualBucket"
  | "testConnection"
>;

interface AppShellRefs {
  filterInputRef: RefObject<HTMLInputElement | null>;
  pathInputRef: RefObject<HTMLInputElement | null>;
  tableRef: RefObject<HTMLDivElement | null>;
}

export interface AppShellActions {
  contextMenus: Omit<AppShellContextMenuProps, "openCopyDialog">;
  dialogs: DialogActions & {
    copyText(label: string, value: string): void | Promise<void>;
  };
  diagnostics: {
    onSetOpen: AppShellOverlayProps["diagnostics"]["onSetOpen"];
    onVerboseLoggingChange: AppShellOverlayProps["diagnostics"]["onVerboseLoggingChange"];
  };
  palette: {
    onAction: NonNullable<AppShellOverlayProps["palette"]>["onAction"];
    onClose: NonNullable<AppShellOverlayProps["palette"]>["onClose"];
    setQuery: NonNullable<AppShellOverlayProps["palette"]>["setQuery"];
  };
  preview: {
    onCancel: NonNullable<AppShellOverlayProps["preview"]>["onCancel"];
    onClose: NonNullable<AppShellOverlayProps["preview"]>["onClose"];
    requestDownload: NonNullable<AppShellOverlayProps["preview"]>["requestDownload"];
  };
  setDialog(update: DialogStateUpdater): void;
  sidebar: AppShellProps["sidebar"];
  uploadHandlers: AppShellProps["uploadHandlers"];
  warnings: {
    onDismiss(key: string): void;
  };
  workspace: Omit<AppShellWorkspaceProps["actions"], "onDismissWarning" | "onToggleTransfers"> & {
    toggleTransferDrawer(): void | Promise<void>;
  };
}

export interface AppShellPropsOptions {
  actions: AppShellActions;
  refs: AppShellRefs;
}
