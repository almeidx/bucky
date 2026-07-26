import {
  Download,
  Ellipsis,
  Monitor,
  Moon,
  PanelRight,
  RefreshCw,
  Sun,
  TerminalSquare,
  Upload,
} from "lucide-react";
import type { ReactElement } from "react";
import {
  setThemeMode,
  themeModeLabel,
  useThemeMode,
  type ThemeMode,
} from "../../state/themeModeStore.js";
import { Button } from "../ui/button.js";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu.js";
import type { WorkspaceToolbarModel } from "./workspaceToolbarModel.js";
import type { WorkspaceToolbarProps } from "./workspaceTopBarTypes.js";

interface WorkspaceToolbarActionsMenuProps {
  model: Pick<WorkspaceToolbarModel, "inspectorButton" | "transferButton" | "uploadButton">;
  onOpenDiagnostics: WorkspaceToolbarProps["onOpenDiagnostics"];
  onRefresh: WorkspaceToolbarProps["onRefresh"];
  onToggleInspector: WorkspaceToolbarProps["onToggleInspector"];
  onToggleTransfers: WorkspaceToolbarProps["onToggleTransfers"];
  onUpload: WorkspaceToolbarProps["onUpload"];
}

export function WorkspaceToolbarActionsMenu({
  model,
  onOpenDiagnostics,
  onRefresh,
  onToggleInspector,
  onToggleTransfers,
  onUpload,
}: WorkspaceToolbarActionsMenuProps): ReactElement {
  const themeMode = useThemeMode();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            aria-label="More workspace actions"
            data-workspace-toolbar-control="actions-menu"
            data-workspace-transfer-toggle=""
            size="icon-lg"
            type="button"
            variant="outline"
          />
        }
      >
        <Ellipsis data-icon="inline-start" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Workspace actions</DropdownMenuLabel>
          <DropdownMenuItem data-workspace-toolbar-control="refresh" onClick={onRefresh}>
            <RefreshCw />
            Refresh
          </DropdownMenuItem>
          <DropdownMenuItem
            data-workspace-toolbar-control="upload"
            disabled={model.uploadButton.disabled}
            onClick={onUpload}
          >
            <Upload />
            Upload files or folders
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onOpenDiagnostics}>
            <TerminalSquare />
            Diagnostics
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Workspace panels</DropdownMenuLabel>
          <DropdownMenuCheckboxItem
            checked={model.inspectorButton.pressed}
            closeOnClick
            data-workspace-toolbar-control="inspector"
            disabled={model.inspectorButton.disabled}
            onCheckedChange={onToggleInspector}
          >
            <PanelRight />
            Inspector
          </DropdownMenuCheckboxItem>
          <DropdownMenuCheckboxItem
            checked={model.transferButton.pressed}
            closeOnClick
            data-workspace-toolbar-control="transfers"
            disabled={model.transferButton.disabled}
            onCheckedChange={onToggleTransfers}
          >
            <Download />
            Transfers
          </DropdownMenuCheckboxItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger data-workspace-toolbar-control="theme">
              <ThemeIcon mode={themeMode} />
              Theme: {themeModeLabel(themeMode)}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuGroup>
                <DropdownMenuLabel>Theme</DropdownMenuLabel>
                <DropdownMenuRadioGroup
                  value={themeMode}
                  onValueChange={(value) => setThemeMode(value as ThemeMode)}
                >
                  <DropdownMenuRadioItem
                    closeOnClick
                    data-workspace-toolbar-control="theme"
                    value="system"
                  >
                    <Monitor />
                    System
                  </DropdownMenuRadioItem>
                  <DropdownMenuRadioItem
                    closeOnClick
                    data-workspace-toolbar-control="theme"
                    value="light"
                  >
                    <Sun />
                    Light
                  </DropdownMenuRadioItem>
                  <DropdownMenuRadioItem
                    closeOnClick
                    data-workspace-toolbar-control="theme"
                    value="dark"
                  >
                    <Moon />
                    Dark
                  </DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
              </DropdownMenuGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ThemeIcon({ mode }: { mode: ThemeMode }): ReactElement {
  if (mode === "system") {
    return <Monitor />;
  }
  if (mode === "light") {
    return <Sun />;
  }
  return <Moon />;
}
