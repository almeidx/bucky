import { Calculator, Folder, KeyRound, Link } from "lucide-react";
import { useId, type ReactElement } from "react";
import { Button } from "#components/ui/button";
import { ButtonGroup } from "#components/ui/button-group";
import { Spinner } from "#components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "#components/ui/tooltip";
import { commandApplies, commandBlock, commandLabel } from "../../../../../shared/commands.js";
import { copyBucketName, copySelection } from "../../../commands/clipboard.js";
import { commandFacts, useCommandContext } from "../../../commands/commands.js";
import { calculateSelectedFolderSize } from "../details/inspectorActions.js";

export function SelectionInspectorCopyActions({ bucket }: { bucket?: string }): ReactElement {
	const uriReasonId = useId();
	const folderSizeReasonId = useId();
	const facts = commandFacts(useCommandContext());
	const copyUrisLabel = commandLabel("copy-uri", facts);
	const copyUrisDisabledReason = commandBlock("copy-uri", facts)?.reason;
	const folderSizeBlock = commandBlock("calculate-folder-size", facts);
	const folderSize = commandApplies("calculate-folder-size", facts)
		? {
				disabledReason: folderSizeBlock?.reason,
				label: commandLabel("calculate-folder-size", facts),
				pending: Boolean(folderSizeBlock?.busy),
			}
		: undefined;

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
					<TooltipContent>{commandLabel("copy-key", facts)}</TooltipContent>
				</Tooltip>
				<Tooltip>
					<TooltipTrigger
						render={
							<Button
								aria-describedby={copyUrisDisabledReason ? uriReasonId : undefined}
								aria-label="Copy selected S3 URIs"
								className="flex-1 aria-disabled:opacity-50"
								disabled={Boolean(copyUrisDisabledReason)}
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
					<TooltipContent>{copyUrisDisabledReason ?? copyUrisLabel}</TooltipContent>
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
			{copyUrisDisabledReason && (
				<span id={uriReasonId} className="sr-only">
					{copyUrisDisabledReason}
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
