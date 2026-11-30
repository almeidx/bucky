import { Check, MapPin, X } from "lucide-react";
import { useEffect, useRef, type ReactElement } from "react";
import {
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogMedia,
	AlertDialogTitle,
} from "#components/ui/alert-dialog";
import { Spinner } from "#components/ui/spinner";
import { confirmRegionAdoption } from "../../app/region-adoption/regionAdoption.js";
import type { ConnectionScopedDialogState } from "../../state/dialogState.js";
import { ConnectionForm } from "../connections/ConnectionForm.js";
import { ConfirmDeleteBucketDialog } from "./ConfirmDeleteBucketDialog.js";
import { ConfirmRemoveConnectionDialog } from "./ConfirmRemoveConnectionDialog.js";
import { assertNever } from "./dialogContentExhaustive.js";
import { DialogErrorAlert } from "./DialogErrorAlert.js";
import { ManualBucketDialog } from "./ManualBucketDialog.js";
import { usePendingDialogAction } from "./usePendingDialogAction.js";

export function ConnectionScopedDialogContent({ dialog }: { dialog: ConnectionScopedDialogState }): ReactElement {
	switch (dialog.kind) {
		case "connection":
			return <ConnectionForm dialog={dialog} />;
		case "confirm-remove-connection":
			return <ConfirmRemoveConnectionDialog dialog={dialog} />;
		case "confirm-delete-bucket":
			return <ConfirmDeleteBucketDialog dialog={dialog} />;
		case "manual-bucket":
			return <ManualBucketDialog dialog={dialog} />;
		case "region-mismatch":
			return (
				<RegionMismatchDialog
					bucket={dialog.bucket}
					correctRegion={dialog.correctRegion}
					currentRegion={dialog.currentRegion}
					error={dialog.error}
				/>
			);
	}
	return assertNever(dialog);
}

export function RegionMismatchDialog({
	bucket,
	correctRegion,
	currentRegion,
	error,
}: {
	bucket: string;
	correctRegion: string;
	currentRegion?: string;
	error?: string;
}): ReactElement {
	const { pending, run } = usePendingDialogAction(confirmRegionAdoption);
	const actionRef = useRef<HTMLButtonElement>(null);
	const wasPendingRef = useRef(false);
	const retry = Boolean(error);

	useEffect(() => {
		if (wasPendingRef.current && !pending) {
			actionRef.current?.focus();
		}
		wasPendingRef.current = pending;
	}, [pending]);

	return (
		<div aria-busy={pending} className="contents">
			<AlertDialogHeader>
				<AlertDialogMedia>
					<MapPin aria-hidden="true" />
				</AlertDialogMedia>
				<AlertDialogTitle>Use Detected Region?</AlertDialogTitle>
				<AlertDialogDescription className="min-w-0 break-words">
					<span className="flex min-w-0 flex-col gap-1">
						<span>
							Bucket: <span className="break-all">{bucket}</span>
						</span>
						<span>
							Configured region: <span className="break-all">{currentRegion ?? "connection default"}</span>
						</span>
						<span>
							Detected region: <span className="break-all">{correctRegion}</span>
						</span>
						<span>Save it for this bucket and retry the request?</span>
					</span>
				</AlertDialogDescription>
			</AlertDialogHeader>
			<DialogErrorAlert message={error} />
			<AlertDialogFooter>
				<AlertDialogCancel disabled={pending} type="button">
					<X data-icon="inline-start" />
					Cancel
				</AlertDialogCancel>
				<AlertDialogAction ref={actionRef} disabled={pending} onClick={() => void run()} type="button">
					{pending ? <Spinner aria-hidden="true" data-icon="inline-start" /> : <Check data-icon="inline-start" />}
					{pending ? "Saving and Retrying" : retry ? "Try Again" : "Save and Retry"}
				</AlertDialogAction>
			</AlertDialogFooter>
		</div>
	);
}
