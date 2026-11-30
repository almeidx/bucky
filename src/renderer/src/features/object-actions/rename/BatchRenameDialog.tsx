import { useStore } from "@tanstack/react-form";
import { Check } from "lucide-react";
import type { ReactElement } from "react";
import { renameDestinationKeyForRow } from "../../../../../shared/modelRenamePlan.js";
import type { RemoteConflictPolicy } from "../../../../../shared/types.js";
import { DescriptionList } from "../../../components/DescriptionList.js";
import { Alert, AlertDescription } from "../../../components/ui/alert.js";
import { Button } from "../../../components/ui/button.js";
import { DialogDescription, DialogHeader, DialogTitle } from "../../../components/ui/dialog.js";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "../../../components/ui/field.js";
import { Input } from "../../../components/ui/input.js";
import { NativeSelect, NativeSelectOption } from "../../../components/ui/native-select.js";
import { Spinner } from "../../../components/ui/spinner.js";
import { pluralize } from "../../../formatters/countFormatters.js";
import { formatS3UriForDisplay } from "../../../formatters/objectDetailFormatters.js";
import type { RenameDialogState } from "../../../state/dialogState.js";
import { DialogFormCancelButton } from "../../dialogs/DialogFormCancelButton.js";
import { DialogFormFooter } from "../../dialogs/DialogFormFooter.js";
import { DialogFormHeaderGroup } from "../../dialogs/DialogFormHeaderGroup.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "../../dialogs/DialogScrollableBody.js";
import { typedConfirmationErrorMessage } from "../../dialogs/typedConfirmationValidation.js";
import { updateRenameDialogField } from "./objectRename.js";
import { PreviewItemList } from "./PreviewItemList.js";
import type { RenameDialogFormApi } from "./RenameDialog.js";
import {
	batchRenameDestinationError,
	effectiveRenameDestinationBucket,
	isRenameDisabled,
	renameDestinationBucketError,
	renameDialogWithFormValues,
	renameOverwriteExamples,
} from "./renameDialogState.js";

interface BatchRenameDialogProps {
	dialog: RenameDialogState;
	form: RenameDialogFormApi;
}

export function BatchRenameDialog({ dialog, form }: BatchRenameDialogProps): ReactElement {
	const isSubmitting = useStore(form.store, (state) => state.isSubmitting);
	const operationLabel = dialog.operation === "copy" ? "Copy" : "Move";

	return (
		<form
			aria-busy={isSubmitting}
			className={DIALOG_FORM_LAYOUT_CLASS_NAME}
			noValidate
			onSubmit={(event) => {
				event.preventDefault();
				if (form.state.isSubmitting) {
					return;
				}
				void form.handleSubmit();
			}}
		>
			<DialogFormHeaderGroup error={dialog.error}>
				<DialogHeader>
					<DialogTitle>{operationLabel} objects</DialogTitle>
					<DialogDescription className="sr-only">
						Review the destination and conflict handling before queueing this {operationLabel.toLowerCase()}.
					</DialogDescription>
				</DialogHeader>
			</DialogFormHeaderGroup>
			<DialogScrollableBody>
				<form.Subscribe selector={(state) => state.values}>
					{(values) => <BatchRenameSummary dialog={renameDialogWithFormValues(dialog, values)} />}
				</form.Subscribe>
				<BatchRenameDestinationControls dialog={dialog} form={form} />
				<form.Subscribe selector={(state) => state.values}>
					{(values) => <BatchRenameRiskNotice dialog={renameDialogWithFormValues(dialog, values)} />}
				</form.Subscribe>
				<BatchRenameTypedConfirmation dialog={dialog} form={form} />
			</DialogScrollableBody>
			<DialogFormFooter>
				<DialogFormCancelButton disabled={isSubmitting} />
				<form.Subscribe selector={(state) => [state.values, state.canSubmit, state.isSubmitting] as const}>
					{([values, canSubmit, isSubmitting]) => (
						<Button
							aria-label={isSubmitting ? `Queueing ${operationLabel.toLowerCase()}` : operationLabel}
							disabled={!canSubmit || isSubmitting || isRenameDisabled(renameDialogWithFormValues(dialog, values))}
							type="submit"
						>
							{isSubmitting ? <Spinner data-icon="inline-start" /> : <Check data-icon="inline-start" />}
							{isSubmitting ? `Queueing ${operationLabel.toLowerCase()}…` : operationLabel}
						</Button>
					)}
				</form.Subscribe>
			</DialogFormFooter>
		</form>
	);
}

function BatchRenameSummary({ dialog }: { dialog: RenameDialogState }): ReactElement {
	const firstRow = dialog.rows[0];
	const destinationKey = firstRow
		? renameDestinationKeyForRow(firstRow, dialog.destinationPrefix, dialog.source.prefix)
		: dialog.destinationPrefix;
	const mapping = firstRow
		? `${firstRow.key} → ${firstRow.type === "prefix" ? dialog.destinationPrefix || "(bucket root)" : destinationKey}`
		: undefined;
	const resolvedDestinationKey = firstRow?.type === "prefix" ? dialog.destinationPrefix : destinationKey;
	return (
		<DescriptionList
			aria-label={`${dialog.operation === "copy" ? "Copy" : "Move"} review`}
			items={[
				{ label: "Selected", value: pluralize(dialog.rows.length, "item") },
				{
					label: "Source URI",
					value: formatS3UriForDisplay(dialog.source.bucket, dialog.source.prefix),
				},
				{
					label: "Destination URI",
					value: formatS3UriForDisplay(effectiveRenameDestinationBucket(dialog), resolvedDestinationKey),
				},
				...(mapping ? [{ label: "Example mapping", value: mapping }] : []),
			]}
		/>
	);
}

interface BatchRenameRiskNoticeProps {
	dialog: RenameDialogState;
}

function BatchRenameRiskNotice({ dialog }: BatchRenameRiskNoticeProps): ReactElement {
	return (
		<>
			{dialog.operation === "move" && (
				<Alert>
					<AlertDescription>
						Move copies each object, then deletes its original. It is not atomic; partial failure can leave objects in
						both locations.
					</AlertDescription>
				</Alert>
			)}
			{dialog.remoteConflictPolicy === "overwrite" && (
				<Alert variant="destructive">
					<AlertDescription>
						Overwrite policy may replace existing destination objects in {effectiveRenameDestinationBucket(dialog)}.
						<PreviewItemList
							aria-label="Objects that may be overwritten"
							items={renameOverwriteExamples(dialog.rows, dialog.destinationPrefix, dialog.source.prefix)}
						/>
					</AlertDescription>
				</Alert>
			)}
		</>
	);
}

const DESTINATION_BUCKET_DESCRIPTION_ID = "batch-rename-destination-bucket-description";
const DESTINATION_BUCKET_ERROR_ID = "batch-rename-destination-bucket-error";
const DESTINATION_PREFIX_DESCRIPTION_ID = "batch-rename-destination-prefix-description";
const DESTINATION_PREFIX_ERROR_ID = "batch-rename-destination-prefix-error";

interface BatchRenameDestinationControlsProps {
	dialog: RenameDialogState;
	form: RenameDialogFormApi;
}

function BatchRenameDestinationControls({ dialog, form }: BatchRenameDestinationControlsProps): ReactElement {
	const isSubmitting = useStore(form.store, (state) => state.isSubmitting);
	const values = useStore(form.store, (state) => state.values);
	return (
		<FieldGroup>
			<form.Field name="destinationBucket">
				{(field) => {
					const error = renameDestinationBucketError(renameDialogWithFormValues(dialog, values));
					return (
						<Field data-disabled={isSubmitting} data-invalid={Boolean(error)}>
							<FieldLabel htmlFor="batch-rename-destination-bucket">Destination bucket</FieldLabel>
							<Input
								aria-describedby={`${DESTINATION_BUCKET_DESCRIPTION_ID}${error ? ` ${DESTINATION_BUCKET_ERROR_ID}` : ""}`}
								aria-invalid={Boolean(error)}
								aria-label="Destination bucket"
								disabled={isSubmitting}
								id="batch-rename-destination-bucket"
								name={field.name}
								value={field.state.value}
								onBlur={field.handleBlur}
								onChange={(event) => {
									const destinationBucket = event.currentTarget.value;
									field.handleChange(destinationBucket);
									updateRenameDialogField(dialog, "destinationBucket", destinationBucket);
								}}
							/>
							<FieldDescription id={DESTINATION_BUCKET_DESCRIPTION_ID}>
								Leave empty to use {dialog.source.bucket}.
							</FieldDescription>
							{error && <FieldError id={DESTINATION_BUCKET_ERROR_ID}>{error}</FieldError>}
						</Field>
					);
				}}
			</form.Field>
			<form.Field name="destinationPrefix">
				{(field) => {
					const error = batchRenameDestinationError(renameDialogWithFormValues(dialog, values));
					return (
						<Field data-disabled={isSubmitting} data-invalid={Boolean(error)}>
							<FieldLabel htmlFor="batch-rename-destination-prefix">Destination prefix</FieldLabel>
							<Input
								aria-describedby={`${DESTINATION_PREFIX_DESCRIPTION_ID}${error ? ` ${DESTINATION_PREFIX_ERROR_ID}` : ""}`}
								aria-invalid={Boolean(error)}
								aria-label="Destination prefix"
								disabled={isSubmitting}
								id="batch-rename-destination-prefix"
								name={field.name}
								value={field.state.value}
								onBlur={field.handleBlur}
								onChange={(event) => {
									const destinationPrefix = event.currentTarget.value;
									field.handleChange(destinationPrefix);
									updateRenameDialogField(dialog, "destinationPrefix", destinationPrefix);
								}}
							/>
							<FieldDescription id={DESTINATION_PREFIX_DESCRIPTION_ID}>
								Keys are concatenated literally. End with / to place each object's relative key beneath this prefix.
							</FieldDescription>
							{error && <FieldError id={DESTINATION_PREFIX_ERROR_ID}>{error}</FieldError>}
						</Field>
					);
				}}
			</form.Field>
			<form.Field name="remoteConflictPolicy">
				{(field) => (
					<Field data-disabled={isSubmitting}>
						<FieldLabel htmlFor="batch-rename-remote-conflict-policy">Remote conflict policy</FieldLabel>
						<NativeSelect
							aria-label="Remote conflict policy"
							disabled={isSubmitting}
							id="batch-rename-remote-conflict-policy"
							name={field.name}
							value={field.state.value}
							onBlur={field.handleBlur}
							onChange={(event) => {
								const remoteConflictPolicy = event.currentTarget.value as RemoteConflictPolicy;
								field.handleChange(remoteConflictPolicy);
								updateRenameDialogField(dialog, "remoteConflictPolicy", remoteConflictPolicy);
							}}
						>
							<NativeSelectOption value="cancel">Cancel if a destination exists</NativeSelectOption>
							<NativeSelectOption value="skip">Skip existing destinations</NativeSelectOption>
							<NativeSelectOption value="overwrite">Overwrite existing destinations</NativeSelectOption>
						</NativeSelect>
					</Field>
				)}
			</form.Field>
		</FieldGroup>
	);
}

const TYPED_RENAME_CONFIRMATION_ERROR_ID = "batch-rename-typed-confirmation-error";
const TYPED_RENAME_CONFIRMATION_DESCRIPTION_ID = "batch-rename-typed-confirmation-description";

interface BatchRenameTypedConfirmationProps {
	dialog: RenameDialogState;
	form: RenameDialogFormApi;
}

export function BatchRenameTypedConfirmation({ dialog, form }: BatchRenameTypedConfirmationProps): ReactElement | null {
	const isSubmitting = useStore(form.store, (state) => state.isSubmitting);
	if (!dialog.typedValue) {
		return null;
	}
	return (
		<FieldGroup>
			<form.Field name="typed">
				{(field) => {
					const errorMessage = typedConfirmationErrorMessage(field.state.value, dialog.typedValue);
					const invalid = Boolean(errorMessage);
					return (
						<Field data-disabled={isSubmitting} data-invalid={invalid}>
							<FieldLabel htmlFor="batch-rename-typed-confirmation">Confirmation</FieldLabel>
							<Input
								aria-describedby={`${TYPED_RENAME_CONFIRMATION_DESCRIPTION_ID}${invalid ? ` ${TYPED_RENAME_CONFIRMATION_ERROR_ID}` : ""}`}
								aria-invalid={invalid}
								aria-label="Confirmation"
								disabled={isSubmitting}
								id="batch-rename-typed-confirmation"
								name={field.name}
								value={field.state.value}
								onBlur={field.handleBlur}
								onChange={(event) => {
									const typed = event.currentTarget.value;
									field.handleChange(typed);
									updateRenameDialogField(dialog, "typed", typed);
								}}
								required
							/>
							<FieldDescription id={TYPED_RENAME_CONFIRMATION_DESCRIPTION_ID}>
								Recursive {dialog.operation === "copy" ? "copy" : "move"} discovers objects while it runs. Confirmation
								is required before queueing it.
							</FieldDescription>
							{errorMessage && <FieldError id={TYPED_RENAME_CONFIRMATION_ERROR_ID}>{errorMessage}</FieldError>}
						</Field>
					);
				}}
			</form.Field>
		</FieldGroup>
	);
}
