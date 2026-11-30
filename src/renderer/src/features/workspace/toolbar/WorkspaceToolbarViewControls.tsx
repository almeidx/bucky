import { Activity, ChevronDown, PanelRight, TerminalSquare } from "lucide-react";
import type { ReactElement } from "react";
import { diagnosticsOpenerRef } from "../../../app/focusTargets.js";
import { ThemeModeIcon } from "../../../components/ThemeModeIcon.js";
import { Button } from "../../../components/ui/button.js";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuLabel,
	DropdownMenuTrigger,
} from "../../../components/ui/dropdown-menu.js";
import { ToggleGroup, ToggleGroupItem } from "../../../components/ui/toggle-group.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../../components/ui/tooltip.js";
import { themeModeLabel, useThemeMode } from "../../../state/themeModeStore.js";
import { runCommand } from "../../commands/commands.js";
import { TRANSFER_DRAWER_REGION_ID } from "../../transfers/drawer/TransferDrawer.js";
import { ThemeModeMenuItems } from "../ThemeModeMenuItems.js";
import type { WorkspaceToolbarModel } from "./workspaceToolbarModel.js";

interface WorkspaceToolbarViewControlsProps {
	model: Pick<WorkspaceToolbarModel, "diagnosticsButton" | "inspectorButton" | "transferButton">;
}

export function WorkspaceToolbarViewControls({ model }: WorkspaceToolbarViewControlsProps): ReactElement {
	const value = [
		...(model.inspectorButton.pressed ? ["inspector"] : []),
		...(model.transferButton.pressed ? ["transfers"] : []),
	];

	return (
		<div className="flex items-center gap-2">
			<ToggleGroup
				aria-label="Workspace views"
				multiple
				size="lg"
				value={value}
				variant="outline"
				onValueChange={(nextValue) => {
					if (nextValue.includes("inspector") !== model.inspectorButton.pressed) {
						void runCommand("toggle-inspector");
					}
					if (nextValue.includes("transfers") !== model.transferButton.pressed) {
						void runCommand("toggle-transfers");
					}
				}}
			>
				<Tooltip>
					<TooltipTrigger
						render={
							<ToggleGroupItem
								aria-label={model.inspectorButton.ariaLabel}
								data-workspace-toolbar-control="inspector"
								disabled={model.inspectorButton.disabled}
								value="inspector"
							/>
						}
					>
						<PanelRight data-icon="inline-start" />
					</TooltipTrigger>
					<TooltipContent>{model.inspectorButton.tooltip}</TooltipContent>
				</Tooltip>
				<Tooltip>
					<TooltipTrigger
						render={
							<ToggleGroupItem
								aria-controls={TRANSFER_DRAWER_REGION_ID}
								aria-label={model.transferButton.ariaLabel}
								data-workspace-activity-control=""
								data-workspace-toolbar-control="transfers"
								disabled={model.transferButton.disabled}
								value="transfers"
							/>
						}
					>
						<Activity data-icon="inline-start" />
					</TooltipTrigger>
					<TooltipContent>{model.transferButton.tooltip}</TooltipContent>
				</Tooltip>
			</ToggleGroup>
			<Tooltip>
				<TooltipTrigger
					render={
						<Button
							aria-label={model.diagnosticsButton.ariaLabel}
							ref={diagnosticsOpenerRef}
							size="icon-lg"
							type="button"
							variant="outline"
							onClick={() => void runCommand("open-diagnostics")}
						/>
					}
				>
					<TerminalSquare data-icon="inline-start" />
				</TooltipTrigger>
				<TooltipContent>{model.diagnosticsButton.tooltip}</TooltipContent>
			</Tooltip>
			<ThemeToggle />
		</div>
	);
}

function ThemeToggle(): ReactElement {
	const themeMode = useThemeMode();
	const label = themeModeLabel(themeMode);
	const accessibleLabel = `Theme: ${label}`;

	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<Button
						aria-label={accessibleLabel}
						data-workspace-toolbar-control="theme"
						size="lg"
						type="button"
						variant="outline"
					/>
				}
			>
				<ThemeModeIcon data-icon="inline-start" mode={themeMode} />
				{label}
				<ChevronDown data-icon="inline-end" />
			</DropdownMenuTrigger>
			<DropdownMenuContent className="min-w-60" align="end">
				<DropdownMenuGroup>
					<DropdownMenuLabel>Theme</DropdownMenuLabel>
					<ThemeModeMenuItems mode={themeMode} />
				</DropdownMenuGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
