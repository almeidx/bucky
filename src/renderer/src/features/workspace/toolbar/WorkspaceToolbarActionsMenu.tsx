import { Activity, Ellipsis, FilePlus2, FolderPlus, PanelRight, TerminalSquare, Upload } from "lucide-react";
import type { ReactElement } from "react";
import { diagnosticsOpenerRef } from "../../../app/focusTargets.js";
import { ThemeModeIcon } from "../../../components/ThemeModeIcon.js";
import { Button } from "../../../components/ui/button.js";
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
} from "../../../components/ui/dropdown-menu.js";
import { themeModeLabel, useThemeMode } from "../../../state/themeModeStore.js";
import { runCommand } from "../../commands/commands.js";
import { TRANSFER_DRAWER_REGION_ID } from "../../transfers/drawer/TransferDrawer.js";
import { ThemeModeMenuItems } from "../ThemeModeMenuItems.js";
import type { WorkspaceToolbarModel } from "./workspaceToolbarModel.js";

interface WorkspaceToolbarActionsMenuProps {
	model: Pick<
		WorkspaceToolbarModel,
		"inspectorButton" | "newFolderButton" | "newTextFileButton" | "transferButton" | "uploadButton"
	>;
}

export function WorkspaceToolbarActionsMenu({ model }: WorkspaceToolbarActionsMenuProps): ReactElement {
	const themeMode = useThemeMode();

	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<Button
						aria-label="More workspace actions"
						data-workspace-activity-control=""
						data-workspace-toolbar-control="actions-menu"
						ref={diagnosticsOpenerRef}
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
						data-workspace-toolbar-control="upload"
						disabled={model.uploadButton.disabled}
						onClick={() => void runCommand("upload")}
					>
						<Upload />
						{model.uploadButton.ariaLabel}
					</DropdownMenuItem>
					<DropdownMenuItem
						data-workspace-toolbar-control="new-folder"
						disabled={model.newFolderButton.disabled}
						onClick={() => window.setTimeout(() => void runCommand("new-folder"), 0)}
					>
						<FolderPlus />
						{model.newFolderButton.ariaLabel}
					</DropdownMenuItem>
					<DropdownMenuItem
						data-workspace-toolbar-control="new-text-file"
						disabled={model.newTextFileButton.disabled}
						onClick={() => window.setTimeout(() => void runCommand("new-text-file"), 0)}
					>
						<FilePlus2 />
						{model.newTextFileButton.ariaLabel}
					</DropdownMenuItem>
					<DropdownMenuItem onClick={() => void runCommand("open-diagnostics")}>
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
						onCheckedChange={() => void runCommand("toggle-inspector")}
					>
						<PanelRight />
						Inspector
					</DropdownMenuCheckboxItem>
					<DropdownMenuCheckboxItem
						aria-controls={TRANSFER_DRAWER_REGION_ID}
						checked={model.transferButton.pressed}
						closeOnClick
						data-workspace-toolbar-control="transfers"
						disabled={model.transferButton.disabled}
						onCheckedChange={() => void runCommand("toggle-transfers")}
					>
						<Activity />
						Activity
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
