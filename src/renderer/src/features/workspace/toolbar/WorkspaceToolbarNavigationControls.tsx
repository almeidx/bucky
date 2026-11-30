import { ArrowUp, ChevronLeft, ChevronRight, FilePlus2, FolderPlus, RefreshCw, Upload, X } from "lucide-react";
import type { ReactElement } from "react";
import { ButtonGroup } from "../../../components/ui/button-group.js";
import { Button } from "../../../components/ui/button.js";
import { Spinner } from "../../../components/ui/spinner.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../../components/ui/tooltip.js";
import { runCommand } from "../../commands/commands.js";
import { refreshOrCancelRefresh } from "./workspaceToolbarActions.js";
import type { WorkspaceToolbarModel } from "./workspaceToolbarModel.js";

interface WorkspaceToolbarNavigationControlsProps {
	model: Pick<
		WorkspaceToolbarModel,
		| "backButton"
		| "forwardButton"
		| "newFolderButton"
		| "newTextFileButton"
		| "refreshButton"
		| "upButton"
		| "uploadButton"
	>;
	showSecondaryActions?: boolean;
}

// `focusableWhenDisabled` uses aria-disabled instead of the native :disabled state so Base UI
// can keep tooltip triggers hoverable and focusable. Preserve the stock disabled opacity here.
const FOCUSABLE_DISABLED_BUTTON_CLASS_NAME = "aria-disabled:opacity-50";

export function WorkspaceToolbarNavigationControls({
	model,
	showSecondaryActions = true,
}: WorkspaceToolbarNavigationControlsProps): ReactElement {
	return (
		<>
			<ButtonGroup aria-label="Browser navigation">
				<Tooltip>
					<TooltipTrigger
						data-slot="button"
						render={
							<Button
								aria-label={model.backButton.ariaLabel}
								className={FOCUSABLE_DISABLED_BUTTON_CLASS_NAME}
								disabled={model.backButton.disabled}
								focusableWhenDisabled
								onClick={() => void runCommand("back")}
								size="icon-lg"
								type="button"
								variant="outline"
							/>
						}
					>
						<ChevronLeft data-icon="inline-start" />
					</TooltipTrigger>
					<TooltipContent className="break-words">{model.backButton.tooltip}</TooltipContent>
				</Tooltip>
				<Tooltip>
					<TooltipTrigger
						data-slot="button"
						render={
							<Button
								aria-label={model.forwardButton.ariaLabel}
								className={FOCUSABLE_DISABLED_BUTTON_CLASS_NAME}
								disabled={model.forwardButton.disabled}
								focusableWhenDisabled
								onClick={() => void runCommand("forward")}
								size="icon-lg"
								type="button"
								variant="outline"
							/>
						}
					>
						<ChevronRight data-icon="inline-start" />
					</TooltipTrigger>
					<TooltipContent className="break-words">{model.forwardButton.tooltip}</TooltipContent>
				</Tooltip>
				<Tooltip>
					<TooltipTrigger
						data-slot="button"
						render={
							<Button
								aria-label={model.upButton.ariaLabel}
								className={FOCUSABLE_DISABLED_BUTTON_CLASS_NAME}
								disabled={model.upButton.disabled}
								focusableWhenDisabled
								onClick={() => void runCommand("up")}
								size="icon-lg"
								type="button"
								variant="outline"
							/>
						}
					>
						<ArrowUp data-icon="inline-start" />
					</TooltipTrigger>
					<TooltipContent className="break-words">{model.upButton.tooltip}</TooltipContent>
				</Tooltip>
			</ButtonGroup>
			<Tooltip>
				<TooltipTrigger
					data-slot="button"
					render={
						<Button
							aria-busy={model.refreshButton.busy}
							aria-label={model.refreshButton.ariaLabel}
							className={FOCUSABLE_DISABLED_BUTTON_CLASS_NAME}
							data-workspace-toolbar-control="refresh"
							disabled={model.refreshButton.disabled}
							focusableWhenDisabled
							onClick={refreshOrCancelRefresh}
							size="icon-lg"
							type="button"
							variant="outline"
						/>
					}
				>
					{model.refreshButton.cancelable ? (
						<>
							<Spinner
								aria-hidden="true"
								className="group-focus-visible/button:hidden group-hover/button:hidden"
								data-icon="inline-start"
							/>
							<X
								aria-hidden="true"
								className="hidden group-focus-visible/button:block group-hover/button:block"
								data-icon="inline-start"
							/>
						</>
					) : model.refreshButton.busy ? (
						<Spinner aria-hidden="true" data-icon="inline-start" />
					) : (
						<RefreshCw data-icon="inline-start" />
					)}
				</TooltipTrigger>
				<TooltipContent>{model.refreshButton.tooltip}</TooltipContent>
			</Tooltip>
			{showSecondaryActions && (
				<>
					<Tooltip>
						<TooltipTrigger
							data-slot="button"
							render={
								<Button
									aria-label={model.newFolderButton.ariaLabel}
									className={FOCUSABLE_DISABLED_BUTTON_CLASS_NAME}
									data-workspace-toolbar-control="new-folder"
									disabled={model.newFolderButton.disabled}
									focusableWhenDisabled
									onClick={() => void runCommand("new-folder")}
									size="icon-lg"
									type="button"
									variant="outline"
								/>
							}
						>
							<FolderPlus data-icon="inline-start" />
						</TooltipTrigger>
						<TooltipContent>{model.newFolderButton.tooltip}</TooltipContent>
					</Tooltip>
					<Tooltip>
						<TooltipTrigger
							data-slot="button"
							render={
								<Button
									aria-label={model.newTextFileButton.ariaLabel}
									className={FOCUSABLE_DISABLED_BUTTON_CLASS_NAME}
									data-workspace-toolbar-control="new-text-file"
									disabled={model.newTextFileButton.disabled}
									focusableWhenDisabled
									onClick={() => void runCommand("new-text-file")}
									size="icon-lg"
									type="button"
									variant="outline"
								/>
							}
						>
							<FilePlus2 data-icon="inline-start" />
						</TooltipTrigger>
						<TooltipContent>{model.newTextFileButton.tooltip}</TooltipContent>
					</Tooltip>
					<Tooltip>
						<TooltipTrigger
							data-slot="button"
							render={
								<Button
									aria-label={model.uploadButton.ariaLabel}
									className={FOCUSABLE_DISABLED_BUTTON_CLASS_NAME}
									data-workspace-toolbar-control="upload"
									disabled={model.uploadButton.disabled}
									focusableWhenDisabled
									onClick={() => void runCommand("upload")}
									size="icon-lg"
									type="button"
									variant="outline"
								/>
							}
						>
							<Upload data-icon="inline-start" />
						</TooltipTrigger>
						<TooltipContent>{model.uploadButton.tooltip}</TooltipContent>
					</Tooltip>
				</>
			)}
		</>
	);
}
