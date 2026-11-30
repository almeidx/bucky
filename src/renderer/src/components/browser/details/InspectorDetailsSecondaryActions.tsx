import { Braces, Edit3, Ellipsis, Folder, Link, Tags, Trash2 } from "lucide-react";
import { useRef, type ReactElement } from "react";
import { Button } from "#components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "#components/ui/dropdown-menu";
import { copyBucketName } from "../../../commands/clipboard.js";
import { rememberObjectOperationReturnFocus } from "../../dialogs/dialogReturnFocus.js";
import { openRenameDialog } from "../../dialogs/objectRename.js";
import { requestDelete } from "../object-actions/delete/objectDelete.js";
import {
	openShownObjectMetadataDialog,
	openShownObjectPresignDialog,
	openShownObjectTagsDialog,
} from "./inspectorActions.js";

export function InspectorDetailsSecondaryActions(): ReactElement {
	const moreActionsRef = useRef<HTMLButtonElement>(null);
	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<Button ref={moreActionsRef} aria-label="More object actions" size="sm" type="button" variant="outline" />
				}
			>
				<Ellipsis data-icon="inline-start" />
				More
			</DropdownMenuTrigger>
			<DropdownMenuContent align="end">
				<DropdownMenuGroup>
					<DropdownMenuLabel>Edit object</DropdownMenuLabel>
					<DropdownMenuItem onClick={openShownObjectTagsDialog}>
						<Tags />
						Edit tags
					</DropdownMenuItem>
					<DropdownMenuItem onClick={openShownObjectMetadataDialog}>
						<Braces />
						Rewrite metadata
					</DropdownMenuItem>
					<DropdownMenuItem
						onClick={() => {
							rememberObjectOperationReturnFocus(moreActionsRef.current);
							openRenameDialog();
						}}
					>
						<Edit3 />
						Move selection
					</DropdownMenuItem>
				</DropdownMenuGroup>
				<DropdownMenuSeparator />
				<DropdownMenuGroup>
					<DropdownMenuLabel>Share and copy</DropdownMenuLabel>
					<DropdownMenuItem onClick={openShownObjectPresignDialog}>
						<Link />
						Create presigned URL
					</DropdownMenuItem>
					<DropdownMenuItem onClick={() => void copyBucketName()}>
						<Folder />
						Copy bucket name
					</DropdownMenuItem>
				</DropdownMenuGroup>
				<DropdownMenuSeparator />
				<DropdownMenuGroup>
					<DropdownMenuItem onClick={() => void requestDelete()} variant="destructive">
						<Trash2 />
						Delete object
					</DropdownMenuItem>
				</DropdownMenuGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
