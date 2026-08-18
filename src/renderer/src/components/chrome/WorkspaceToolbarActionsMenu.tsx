import {
  Download,
  Ellipsis,
  FilePlus2,
  FolderPlus,
  PanelRight,
  RefreshCw,
  TerminalSquare,
  Upload,
} from "lucide-react";
import type { ReactElement } from "react";
import { cn } from "../../lib/utils.js";
import { themeModeLabel, useThemeMode } from "../../state/themeModeStore.js";
import { Button } from "../ui/button.js";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu.js";
import { ThemeModeIcon } from "../theme/ThemeModeIcon.js";
import { ThemeModeMenuItems } from "../theme/ThemeModeMenuItems.js";
import type { WorkspaceToolbarModel } from "./workspaceToolbarModel.js";
import type { WorkspaceToolbarProps } from "./workspaceTopBarTypes.js";

interface WorkspaceToolbarActionsMenuProps {
  model: Pick<
    WorkspaceToolbarModel,
    | "createButton"
    | "inspectorButton"
    | "refreshButton"
    | "transferButton"
    | "uploadButton"
  >;
  onOpenDiagnostics: WorkspaceToolbarProps["onOpenDiagnostics"];
  onRefresh: WorkspaceToolbarProps["onRefresh"];
  onNewFolder: WorkspaceToolbarProps["onNewFolder"];
  onNewTextFile: WorkspaceToolbarProps["onNewTextFile"];
  onToggleInspector: WorkspaceToolbarProps["onToggleInspector"];
  onToggleTransfers: WorkspaceToolbarProps["onToggleTransfers"];
  onUpload: WorkspaceToolbarProps["onUpload"];
}

export function WorkspaceToolbarActionsMenu({
  model,
  onOpenDiagnostics,
  onRefresh,
  onNewFolder,
  onNewTextFile,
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
          <DropdownMenuItem
            data-workspace-toolbar-control="refresh"
            disabled={model.refreshButton.disabled}
            onClick={onRefresh}
          >
            <RefreshCw
              className={cn(model.refreshButton.refreshing && "motion-safe:animate-spin")}
            />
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
          <DropdownMenuItem
            data-workspace-toolbar-control="new-folder"
            disabled={model.createButton.disabled}
            onClick={() => window.setTimeout(onNewFolder, 0)}
          >
            <FolderPlus />
            New Folder
          </DropdownMenuItem>
          <DropdownMenuItem
            data-workspace-toolbar-control="new-text-file"
            disabled={model.createButton.disabled}
            onClick={() => window.setTimeout(onNewTextFile, 0)}
          >
            <FilePlus2 />
            New Text File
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
            <DropdownMenuSubTrigger
              aria-label={`Theme: ${themeModeLabel(themeMode)}`}
              className="[&>svg:last-child]:ml-0"
              data-workspace-toolbar-control="theme"
            >
              <ThemeModeIcon mode={themeMode} />
              <span>Theme</span>
              <span className="ml-auto text-muted-foreground">{themeModeLabel(themeMode)}</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="min-w-60">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Theme</DropdownMenuLabel>
                <ThemeModeMenuItems mode={themeMode} />
              </DropdownMenuGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
