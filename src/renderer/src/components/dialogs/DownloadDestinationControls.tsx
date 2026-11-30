import type { ReactElement } from "react";
import type { DownloadDialogState } from "../../state/dialogStore.js";
import type { DownloadAttemptPhase } from "../../state/requestLifecycleStore.js";
import { chooseDownloadDestination } from "../transfers/downloadActions.js";
import { Field, FieldDescription, FieldLabel } from "../ui/field.js";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "../ui/input-group.js";
import { Spinner } from "../ui/spinner.js";
import { type DownloadDialogModel, updateDownloadDialogField } from "./dialogContentState.js";
import type { DownloadDialogFormApi } from "./useDownloadDialogForm.js";

const DOWNLOAD_DESTINATION_DESCRIPTION_ID = "download-destination-description";

interface DownloadDestinationControlsProps {
	disabled?: boolean;
	pendingPhase?: DownloadAttemptPhase;
	dialog: DownloadDialogState;
	form: DownloadDialogFormApi;
	model: Pick<DownloadDialogModel, "destinationDescription" | "destinationPlaceholder" | "showSaveAsFileButton">;
}

export function DownloadDestinationControls({
	disabled = false,
	pendingPhase,
	dialog,
	form,
	model,
}: DownloadDestinationControlsProps): ReactElement {
	return (
		<form.Field name="destination">
			{(field) => (
				<Field data-disabled={disabled || undefined}>
					<FieldLabel htmlFor="download-destination">Download destination</FieldLabel>
					<InputGroup data-disabled={disabled || undefined}>
						<InputGroupInput
							aria-describedby={model.destinationDescription ? DOWNLOAD_DESTINATION_DESCRIPTION_ID : undefined}
							id="download-destination"
							disabled={disabled}
							name={field.name}
							value={field.state.value}
							onBlur={field.handleBlur}
							onChange={(event) => {
								const destination = event.currentTarget.value;
								field.handleChange(destination);
								updateDownloadDialogField(dialog, "destination", destination);
							}}
							placeholder={model.destinationPlaceholder}
						/>
						<InputGroupAddon align="block-end" className="flex-wrap">
							<InputGroupButton
								disabled={disabled}
								id="download-browse-directory"
								onClick={() => void chooseDownloadDestination("directory")}
								type="button"
							>
								{pendingPhase === "choosing-directory" && <Spinner aria-hidden="true" data-icon="inline-start" />}
								{pendingPhase === "choosing-directory" ? "Choosing folder" : "Browse"}
							</InputGroupButton>
							{model.showSaveAsFileButton && (
								<InputGroupButton
									disabled={disabled}
									id="download-save-as-file"
									onClick={() => void chooseDownloadDestination("file")}
									type="button"
								>
									{pendingPhase === "choosing-file" && <Spinner aria-hidden="true" data-icon="inline-start" />}
									{pendingPhase === "choosing-file" ? "Choosing file" : "Save as file"}
								</InputGroupButton>
							)}
						</InputGroupAddon>
					</InputGroup>
					{model.destinationDescription && (
						<FieldDescription id={DOWNLOAD_DESTINATION_DESCRIPTION_ID}>{model.destinationDescription}</FieldDescription>
					)}
				</Field>
			)}
		</form.Field>
	);
}
