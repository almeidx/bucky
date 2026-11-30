import { Calculator, Folder, KeyRound, Link } from "lucide-react";
import { useId, type ReactElement } from "react";
import { Button } from "#components/ui/button";
import { ButtonGroup } from "#components/ui/button-group";
import { Spinner } from "#components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "#components/ui/tooltip";
import { copyBucketName, copySelection } from "../../../commands/clipboard.js";
import type { SelectionActionAvailability } from "../../../commands/selectionActionAvailability.js";
import { calculateSelectedFolderSize } from "../details/inspectorActions.js";

interface SelectionInspectorCopyActionsProps {
	availability: SelectionActionAvailability;
	bucket?: string;
}

export function SelectionInspectorCopyActions({
	availability,
	bucket,
}: SelectionInspectorCopyActionsProps): ReactElement {
	const uriReasonId = useId();
	const folderSizeReasonId = useId();
	const folderSize = availability.folderSize;

	return (
		<>
			<ButtonGroup aria-label="Copy and folder actions" className="w-full">
				<Tooltip>
					<TooltipTrigger
						render={
							<Button
								aria-label="Copy bucket name"
								className="flex-1 aria-disabled:opacity-50"
								disabled={!bucket}
								focusableWhenDisabled
								onClick={() => void copyBucketName()}
								size="icon"
								type="button"
								variant="outline"
							/>
						}
					>
						<Folder data-icon="inline-start" />
					</TooltipTrigger>
					<TooltipContent>{bucket ? "Copy bucket name" : "Bucket required."}</TooltipContent>
				</Tooltip>
				<Tooltip>
					<TooltipTrigger
						render={
							<Button
								aria-label="Copy selected keys"
								className="flex-1"
								onClick={() => void copySelection("key")}
								size="icon"
								type="button"
								variant="outline"
							/>
						}
					>
						<KeyRound data-icon="inline-start" />
					</TooltipTrigger>
					<TooltipContent>{availability.copyKeys.label}</TooltipContent>
				</Tooltip>
				<Tooltip>
					<TooltipTrigger
						render={
							<Button
								aria-describedby={availability.copyUris.disabledReason ? uriReasonId : undefined}
								aria-label="Copy selected S3 URIs"
								className="flex-1 aria-disabled:opacity-50"
								disabled={Boolean(availability.copyUris.disabledReason)}
								focusableWhenDisabled
								onClick={() => void copySelection("uri")}
								size="icon"
								type="button"
								variant="outline"
							/>
						}
					>
						<Link data-icon="inline-start" />
					</TooltipTrigger>
					<TooltipContent>{availability.copyUris.disabledReason ?? availability.copyUris.label}</TooltipContent>
				</Tooltip>
				{folderSize && (
					<Tooltip>
						<TooltipTrigger
							render={
								<Button
									aria-busy={folderSize.pending || undefined}
									aria-describedby={folderSize.disabledReason ? folderSizeReasonId : undefined}
									aria-label={folderSize.label}
									className="flex-1 aria-disabled:opacity-50"
									disabled={folderSize.pending}
									focusableWhenDisabled
									onClick={calculateSelectedFolderSize}
									size="icon"
									type="button"
									variant="outline"
								/>
							}
						>
							{folderSize.pending ? <Spinner data-icon="inline-start" /> : <Calculator data-icon="inline-start" />}
						</TooltipTrigger>
						<TooltipContent>{folderSize.disabledReason ?? folderSize.label}</TooltipContent>
					</Tooltip>
				)}
			</ButtonGroup>
			{availability.copyUris.disabledReason && (
				<span id={uriReasonId} className="sr-only">
					{availability.copyUris.disabledReason}
				</span>
			)}
			{folderSize?.disabledReason && (
				<span id={folderSizeReasonId} className="sr-only">
					{folderSize.disabledReason}
				</span>
			)}
		</>
	);
}
