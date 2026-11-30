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
import { pathInputRef } from "../../../app/focusTargets.js";
import type { RegionMismatchDialogState } from "../../../state/dialogState.js";
import { DialogErrorAlert } from "../../dialogs/DialogErrorAlert.js";
import type { DialogFocus } from "../../dialogs/DialogFrame.js";
import { usePendingDialogAction } from "../../dialogs/usePendingDialogAction.js";
import { confirmRegionAdoption } from "./regionAdoption.js";

export const regionMismatchDialogFocus: DialogFocus<RegionMismatchDialogState> = {
	// A failed path jump is retried from the path input, so focus goes back there.
	final:
		(dialog, { opener }) =>
		() =>
			(dialog.retryPath === undefined && opener?.isConnected ? opener : null) ?? pathInputRef.current,
};

export function RegionMismatchDialog({ dialog }: { dialog: RegionMismatchDialogState }): ReactElement {
	const { bucket, correctRegion, currentRegion, error } = dialog;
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
