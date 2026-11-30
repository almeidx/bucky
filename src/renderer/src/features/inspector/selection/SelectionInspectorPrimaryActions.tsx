import { Download, Edit3, Trash2 } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import { ButtonGroup } from "#components/ui/button-group";
import { Spinner } from "#components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "#components/ui/tooltip";
import { commandBlock, commandLabel } from "../../../../../shared/commands.js";
import { commandFacts, useCommandContext } from "../../../app/commandContext.js";
import { rememberReturnFocus } from "../../../app/returnFocus.js";
import { requestDelete } from "../../object-actions/delete/objectDelete.js";
import { openRenameDialog } from "../../object-actions/rename/objectRename.js";
import { requestDownload } from "../../transfers/download/downloadActions.js";

export function SelectionInspectorPrimaryActions(): ReactElement {
	const facts = commandFacts(useCommandContext());
	const downloadPending = Boolean(commandBlock("download", facts));
	const downloadLabel = downloadPending ? "Preparing download" : commandLabel("download", facts, "short");
	const moveLabel = commandLabel("move-selection", facts);
	const deleteLabel = commandLabel("delete-selection", facts, "short");
	return (
		<ButtonGroup aria-label="Selection actions" className="w-full">
			<Tooltip>
				<TooltipTrigger
					render={
						<Button
							aria-label={downloadLabel}
							className="flex-1"
							disabled={downloadPending}
							onClick={() => void requestDownload()}
							size="icon"
							type="button"
						/>
					}
				>
					{downloadPending ? (
						<Spinner aria-hidden="true" data-icon="inline-start" />
					) : (
						<Download data-icon="inline-start" />
					)}
				</TooltipTrigger>
				<TooltipContent>{downloadLabel}</TooltipContent>
			</Tooltip>
			<Tooltip>
				<TooltipTrigger
					render={
						<Button
							aria-label={moveLabel}
							className="flex-1"
							onClick={(event) => {
								rememberReturnFocus("object-operation", event.currentTarget);
								openRenameDialog();
							}}
							size="icon"
							type="button"
							variant="outline"
						/>
					}
				>
					<Edit3 data-icon="inline-start" />
				</TooltipTrigger>
				<TooltipContent>{moveLabel}</TooltipContent>
			</Tooltip>
			<Tooltip>
				<TooltipTrigger
					render={
						<Button
							aria-label={deleteLabel}
							className="flex-1"
							onClick={() => void requestDelete()}
							size="icon"
							type="button"
							variant="destructive"
						/>
					}
				>
					<Trash2 data-icon="inline-start" />
				</TooltipTrigger>
				<TooltipContent>{deleteLabel}</TooltipContent>
			</Tooltip>
		</ButtonGroup>
	);
}
