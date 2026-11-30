import { useForm, useStore } from "@tanstack/react-form";
import { Download } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import { Checkbox } from "#components/ui/checkbox";
import { Spinner } from "#components/ui/spinner";
import type { DownloadPathLayout } from "../../../../../shared/types.js";
import { DialogDescription, DialogHeader, DialogTitle } from "../../../components/ui/dialog.js";
import {
	Field,
	FieldContent,
	FieldDescription,
	FieldGroup,
	FieldLabel,
	FieldLegend,
	FieldSet,
} from "../../../components/ui/field.js";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "../../../components/ui/input-group.js";
import { NativeSelect, NativeSelectOption } from "../../../components/ui/native-select.js";
import type { DownloadDialogState } from "../../../state/dialogState.js";
import { type DownloadAttemptPhase, useDownloadAttempt } from "../../../state/requestLifecycleStore.js";
import { DialogFormCancelButton } from "../../dialogs/DialogFormCancelButton.js";
import { DialogFormFooter } from "../../dialogs/DialogFormFooter.js";
import { DialogFormHeaderGroup } from "../../dialogs/DialogFormHeaderGroup.js";
import type { DialogFocus } from "../../dialogs/DialogFrame.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "../../dialogs/DialogScrollableBody.js";
import { useDialogFormSync } from "../../dialogs/useDialogFormSync.js";
import { chooseDownloadDestination, confirmDownload } from "./downloadActions.js";
import {
	DESTINATION_PICKER_BUTTON_IDS,
	DOWNLOAD_START_BUTTON_ID,
	downloadAttemptStatus,
} from "./downloadAttemptLifecycle.js";
import {
	type DownloadConflictPolicy,
	downloadDialogModel,
	type DownloadDialogModel,
	updateDownloadDialogField,
} from "./downloadDialogState.js";

export const downloadDialogFocus: DialogFocus<DownloadDialogState> = { initial: "#download-destination" };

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

const DOWNLOAD_DESTINATION_DESCRIPTION_ID = "download-destination-description";

interface DownloadDestinationControlsProps {
	disabled: boolean;
	pendingPhase?: DownloadAttemptPhase;
	dialog: DownloadDialogState;
	form: DownloadDialogFormApi;
	model: Pick<DownloadDialogModel, "destinationDescription" | "destinationPlaceholder" | "showSaveAsFileButton">;
}

function DownloadDestinationControls({
	disabled,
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
								id={DESTINATION_PICKER_BUTTON_IDS.directory}
								onClick={() => void chooseDownloadDestination("directory")}
								type="button"
							>
								{pendingPhase === "choosing-directory" && <Spinner aria-hidden="true" data-icon="inline-start" />}
								{pendingPhase === "choosing-directory" ? "Choosing folder" : "Browse"}
							</InputGroupButton>
							{model.showSaveAsFileButton && (
								<InputGroupButton
									disabled={disabled}
									id={DESTINATION_PICKER_BUTTON_IDS.file}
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

const DOWNLOAD_PATH_LAYOUT_ID = "download-keep-bucket-path";
const DOWNLOAD_PATH_LAYOUT_DESCRIPTION_ID = "download-keep-bucket-path-description";

interface DownloadOptionsControlsProps {
	disabled: boolean;
	dialog: DownloadDialogState;
	form: DownloadDialogFormApi;
	model: Pick<DownloadDialogModel, "conflictPolicyOptions" | "pathLayoutOption" | "showRememberDefault">;
}

function DownloadOptionsControls({ disabled, dialog, form, model }: DownloadOptionsControlsProps): ReactElement {
	return (
		<>
			{model.pathLayoutOption && (
				<DownloadPathLayoutControl disabled={disabled} dialog={dialog} form={form} option={model.pathLayoutOption} />
			)}
			<DownloadConflictPolicyControl
				disabled={disabled}
				dialog={dialog}
				form={form}
				options={model.conflictPolicyOptions}
			/>
			<DownloadPreferenceControls
				disabled={disabled}
				dialog={dialog}
				form={form}
				showRememberDefault={model.showRememberDefault}
			/>
		</>
	);
}

interface DownloadPathLayoutControlProps {
	disabled: boolean;
	dialog: DownloadDialogState;
	form: DownloadDialogFormApi;
	option: NonNullable<DownloadDialogModel["pathLayoutOption"]>;
}

function DownloadPathLayoutControl({ disabled, dialog, form, option }: DownloadPathLayoutControlProps): ReactElement {
	return (
		<form.Field name="pathLayout">
			{(field) => (
				<Field data-disabled={disabled || undefined} orientation="horizontal">
					<Checkbox
						aria-describedby={DOWNLOAD_PATH_LAYOUT_DESCRIPTION_ID}
						checked={field.state.value === "bucket"}
						disabled={disabled}
						id={DOWNLOAD_PATH_LAYOUT_ID}
						name={field.name}
						onBlur={field.handleBlur}
						onCheckedChange={(checked) => {
							const pathLayout: DownloadPathLayout = checked ? "bucket" : "selection";
							field.handleChange(pathLayout);
							updateDownloadDialogField(dialog, "pathLayout", pathLayout);
						}}
					/>
					<FieldContent>
						<FieldLabel htmlFor={DOWNLOAD_PATH_LAYOUT_ID}>{option.label}</FieldLabel>
						<FieldDescription id={DOWNLOAD_PATH_LAYOUT_DESCRIPTION_ID}>{option.description}</FieldDescription>
					</FieldContent>
				</Field>
			)}
		</form.Field>
	);
}

interface DownloadConflictPolicyControlProps {
	disabled: boolean;
	dialog: DownloadDialogState;
	form: DownloadDialogFormApi;
	options: DownloadDialogModel["conflictPolicyOptions"];
}

function DownloadConflictPolicyControl({
	disabled,
	dialog,
	form,
	options,
}: DownloadConflictPolicyControlProps): ReactElement {
	return (
		<form.Field name="conflictPolicy">
			{(field) => (
				<Field data-disabled={disabled || undefined}>
					<FieldLabel htmlFor="download-conflict-policy">If a file already exists</FieldLabel>
					<NativeSelect
						aria-label="If a file already exists"
						id="download-conflict-policy"
						disabled={disabled}
						name={field.name}
						value={field.state.value}
						onBlur={field.handleBlur}
						onChange={(event) => {
							const policy = event.currentTarget.value as DownloadConflictPolicy;
							field.handleChange(policy);
							updateDownloadDialogField(dialog, "conflictPolicy", policy);
						}}
					>
						{options.map((option) => (
							<NativeSelectOption key={option.value} value={option.value}>
								{option.label}
							</NativeSelectOption>
						))}
					</NativeSelect>
				</Field>
			)}
		</form.Field>
	);
}

interface DownloadPreferenceControlsProps {
	disabled: boolean;
	dialog: DownloadDialogState;
	form: DownloadDialogFormApi;
	showRememberDefault: boolean;
}

function DownloadPreferenceControls({
	disabled,
	dialog,
	form,
	showRememberDefault,
}: DownloadPreferenceControlsProps): ReactElement {
	return (
		<FieldSet data-disabled={disabled || undefined} disabled={disabled}>
			<FieldLegend variant="label">Download preferences</FieldLegend>
			<FieldGroup>
				{showRememberDefault && (
					<form.Field name="rememberDefault">
						{(field) => (
							<Field data-disabled={disabled || undefined} orientation="horizontal">
								<Checkbox
									checked={field.state.value}
									disabled={disabled}
									id="remember-default-download-directory"
									name={field.name}
									onBlur={field.handleBlur}
									onCheckedChange={(rememberDefault) => {
										field.handleChange(rememberDefault);
										updateDownloadDialogField(dialog, "rememberDefault", rememberDefault);
									}}
								/>
								<FieldLabel htmlFor="remember-default-download-directory">
									Remember as default download directory
								</FieldLabel>
							</Field>
						)}
					</form.Field>
				)}
				<form.Field name="alwaysAsk">
					{(field) => (
						<Field data-disabled={disabled || undefined} orientation="horizontal">
							<Checkbox
								checked={field.state.value}
								disabled={disabled}
								id="always-ask-download-destination"
								name={field.name}
								onBlur={field.handleBlur}
								onCheckedChange={(alwaysAsk) => {
									field.handleChange(alwaysAsk);
									updateDownloadDialogField(dialog, "alwaysAsk", alwaysAsk);
								}}
							/>
							<FieldLabel htmlFor="always-ask-download-destination">Always ask before downloads</FieldLabel>
						</Field>
					)}
				</form.Field>
			</FieldGroup>
		</FieldSet>
	);
}

function useDownloadDialogForm(dialog: DownloadDialogState) {
	const form = useForm({
		defaultValues: downloadDialogFormValues(dialog),
		onSubmit: async () => {
			await confirmDownload();
		},
	});
	useDialogFormSync(form, dialog, downloadDialogFormValues);
	return form;
}

type DownloadDialogFormApi = ReturnType<typeof useDownloadDialogForm>;

function downloadDialogFormValues(dialog: DownloadDialogState) {
	return {
		alwaysAsk: dialog.alwaysAsk,
		conflictPolicy: dialog.conflictPolicy,
		destination: dialog.destination,
		pathLayout: dialog.pathLayout,
		rememberDefault: dialog.rememberDefault,
	};
}
