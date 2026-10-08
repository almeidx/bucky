import type { ComponentProps } from "react";
import type { AppOverlayLayer } from "./AppOverlayLayer.js";
import type { AppShell } from "./AppShell.js";
import type { AppWorkspace } from "./AppWorkspace.js";

export type AppShellProps = ComponentProps<typeof AppShell>;
export type OverlayProps = ComponentProps<typeof AppOverlayLayer>;
export type WorkspaceProps = ComponentProps<typeof AppWorkspace>;
export type ContextMenuProps = OverlayProps["contextMenus"];
export type DiagnosticsProps = OverlayProps["diagnostics"];
export type DialogProps = OverlayProps["dialogs"];
export type SidebarProps = AppShellProps["sidebar"];
