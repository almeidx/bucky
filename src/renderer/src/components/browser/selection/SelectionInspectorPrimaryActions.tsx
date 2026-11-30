import { Download, Edit3, Trash2 } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import { ButtonGroup } from "#components/ui/button-group";
import { Spinner } from "#components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "#components/ui/tooltip";
import { useDownloadAttempt } from "../../../state/requestLifecycleStore.js";
import { rememberObjectOperationReturnFocus } from "../../dialogs/dialogReturnFocus.js";
import { openRenameDialog } from "../../dialogs/objectRename.js";
import { requestDownload } from "../../transfers/downloadActions.js";
import { requestDelete } from "../object-actions/delete/objectDelete.js";

export function SelectionInspectorPrimaryActions(): ReactElement {
	const downloadPending = Boolean(useDownloadAttempt());
	return (
		<ButtonGroup aria-label="Selection actions" className="w-full">
			<Tooltip>
				<TooltipTrigger
					render={
						<Button
							aria-label={downloadPending ? "Preparing download" : "Download"}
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
				<TooltipContent>{downloadPending ? "Preparing download" : "Download"}</TooltipContent>
			</Tooltip>
			<Tooltip>
				<TooltipTrigger
					render={
						<Button
							aria-label="Move selection"
							className="flex-1"
							onClick={(event) => {
								rememberObjectOperationReturnFocus(event.currentTarget);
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
				<TooltipContent>Move selection</TooltipContent>
			</Tooltip>
			<Tooltip>
				<TooltipTrigger
					render={
						<Button
							aria-label="Delete"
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
				<TooltipContent>Delete</TooltipContent>
			</Tooltip>
		</ButtonGroup>
	);
}
