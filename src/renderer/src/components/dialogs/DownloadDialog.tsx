import { useStore } from "@tanstack/react-form";
import { Download } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import { Spinner } from "#components/ui/spinner";
import type { DownloadDialogState } from "../../state/dialogStore.js";
import { useDownloadAttempt } from "../../state/requestLifecycleStore.js";
import { downloadAttemptStatus, DOWNLOAD_START_BUTTON_ID } from "../transfers/downloadAttemptLifecycle.js";
import { DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { FieldGroup } from "../ui/field.js";
import { downloadDialogModel } from "./dialogContentState.js";
import { DialogFormCancelButton } from "./DialogFormCancelButton.js";
import { DialogFormFooter } from "./DialogFormFooter.js";
import { DialogFormHeaderGroup } from "./DialogFormHeaderGroup.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "./DialogScrollableBody.js";
import { DownloadDestinationControls } from "./DownloadDestinationControls.js";
import { DownloadOptionsControls } from "./DownloadOptionsControls.js";
import { useDownloadDialogForm } from "./useDownloadDialogForm.js";

export function DownloadDialog({ dialog }: { dialog: DownloadDialogState }): ReactElement {
	const model = downloadDialogModel(dialog);
	const form = useDownloadDialogForm(dialog);
	const isSubmitting = useStore(form.store, (state) => state.isSubmitting);
	const downloadAttempt = useDownloadAttempt();
	const isBusy = isSubmitting || Boolean(downloadAttempt);
	const submitPendingLabel = (() => {
		switch (downloadAttempt?.phase) {
			case "choosing-directory":
				return "Choosing folder";
			case "choosing-file":
				return "Choosing file";
			case "saving-preferences":
				return "Saving preferences";
			default:
				return "Starting";
		}
	})();

	return (
		<form
			aria-busy={isBusy}
			className={DIALOG_FORM_LAYOUT_CLASS_NAME}
			noValidate
			onSubmit={(event) => {
				event.preventDefault();
				if (form.state.isSubmitting || downloadAttempt) {
					return;
				}
				void form.handleSubmit();
			}}
		>
			<DialogFormHeaderGroup error={dialog.error}>
				<DialogHeader>
					<DialogTitle>Download</DialogTitle>
					<DialogDescription>{model.summary}</DialogDescription>
				</DialogHeader>
			</DialogFormHeaderGroup>
			<form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting] as const}>
				{([canSubmit, isSubmitting]) => (
					<>
						<DialogScrollableBody>
							<FieldGroup data-disabled={isBusy || undefined}>
								<DownloadDestinationControls
									disabled={isBusy}
									pendingPhase={isSubmitting ? undefined : downloadAttempt?.phase}
									dialog={dialog}
									form={form}
									model={model}
								/>
								<DownloadOptionsControls disabled={isBusy} dialog={dialog} form={form} model={model} />
							</FieldGroup>
						</DialogScrollableBody>
						<DialogFormFooter>
							<DialogFormCancelButton disabled={isBusy} />
							<Button
								aria-label={
									isSubmitting
										? downloadAttempt
											? downloadAttemptStatus(downloadAttempt.phase)
											: "Starting download"
										: model.startButton.ariaLabel
								}
								disabled={!canSubmit || isBusy}
								id={DOWNLOAD_START_BUTTON_ID}
								type="submit"
							>
								{isSubmitting ? (
									<Spinner aria-hidden="true" data-icon="inline-start" />
								) : (
									<Download data-icon="inline-start" />
								)}
								{isSubmitting ? submitPendingLabel : model.startButton.label}
							</Button>
						</DialogFormFooter>
					</>
				)}
			</form.Subscribe>
		</form>
	);
}
