import type { ReactElement } from "react";
import { Checkbox } from "#components/ui/checkbox";
import type { DownloadPathLayout } from "../../../../shared/types.js";
import type { DownloadDialogState } from "../../state/dialogStore.js";
import { Field, FieldContent, FieldDescription, FieldLabel } from "../ui/field.js";
import { NativeSelect, NativeSelectOption } from "../ui/native-select.js";
import {
	type DownloadConflictPolicy,
	type DownloadDialogModel,
	updateDownloadDialogField,
} from "./dialogContentState.js";
import { DownloadPreferenceControls } from "./DownloadPreferenceControls.js";
import type { DownloadDialogFormApi } from "./useDownloadDialogForm.js";

const DOWNLOAD_PATH_LAYOUT_ID = "download-keep-bucket-path";
const DOWNLOAD_PATH_LAYOUT_DESCRIPTION_ID = "download-keep-bucket-path-description";

interface DownloadOptionsControlsProps {
	disabled?: boolean;
	dialog: DownloadDialogState;
	form: DownloadDialogFormApi;
	model: Pick<DownloadDialogModel, "conflictPolicyOptions" | "pathLayoutOption" | "showRememberDefault">;
}

export function DownloadOptionsControls({
	disabled = false,
	dialog,
	form,
	model,
}: DownloadOptionsControlsProps): ReactElement {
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
	disabled?: boolean;
	dialog: DownloadDialogState;
	form: DownloadDialogFormApi;
	option: NonNullable<DownloadDialogModel["pathLayoutOption"]>;
}

function DownloadPathLayoutControl({
	disabled = false,
	dialog,
	form,
	option,
}: DownloadPathLayoutControlProps): ReactElement {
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
	disabled?: boolean;
	dialog: DownloadDialogState;
	form: DownloadDialogFormApi;
	options: DownloadDialogModel["conflictPolicyOptions"];
}

function DownloadConflictPolicyControl({
	disabled = false,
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
