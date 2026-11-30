import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import { confirmLoadAll } from "../../app/load-all/loadAll.js";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog.js";

export type LoadAllReason = "filter" | "manual" | "sort";

export function LoadAllDialog({
	estimateMessage,
	filterText,
	reason,
}: {
	estimateMessage: string;
	filterText: string;
	reason: LoadAllReason;
}): ReactElement {
	const confirmLabel = loadAllConfirmLabel(reason);
	return (
		<>
			<DialogHeader>
				<DialogTitle>{loadAllDialogTitle(reason)}</DialogTitle>
				<DialogDescription>
					{estimateMessage}
					{filterText && (
						<>
							{" "}
							Filter: <strong className="break-all">{filterText}</strong>.
						</>
					)}
				</DialogDescription>
			</DialogHeader>
			<DialogFooter>
				<Button aria-label={confirmLabel} onClick={() => void confirmLoadAll()} type="button">
					{confirmLabel}
				</Button>
			</DialogFooter>
		</>
	);
}

function loadAllDialogTitle(reason: LoadAllReason): string {
	if (reason === "filter") {
		return "Load All and Filter";
	}
	if (reason === "sort") {
		return "Load All and Sort";
	}
	return "Load All Rows";
}

function loadAllConfirmLabel(reason: LoadAllReason): string {
	if (reason === "filter") {
		return "Load all and filter";
	}
	if (reason === "sort") {
		return "Load all and sort";
	}
	return "Load all rows";
}
