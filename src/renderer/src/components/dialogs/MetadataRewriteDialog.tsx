import { useForm, useStore } from "@tanstack/react-form";
import { Check } from "lucide-react";
import { ReactElement } from "react";
import { Alert, AlertDescription, AlertTitle } from "#components/ui/alert";
import { Button } from "#components/ui/button";
import { Spinner } from "#components/ui/spinner";
import { metadataRewriteRestoreWarning } from "../../../../shared/modelMetadata.js";
import type { MetadataDialogState } from "../../state/dialogState.js";
import { setDialog } from "../../state/dialogStore.js";
import { DescriptionList } from "../DescriptionList.js";
import { DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { Field, FieldError, FieldGroup, FieldLabel } from "../ui/field.js";
import { Input } from "../ui/input.js";
import { Textarea } from "../ui/textarea.js";
import { DialogFormCancelButton } from "./DialogFormCancelButton.js";
import { DialogFormFooter } from "./DialogFormFooter.js";
import { DialogFormHeaderGroup } from "./DialogFormHeaderGroup.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "./DialogScrollableBody.js";
import {
	metadataDialogHasChanges,
	metadataDialogHasDuplicateUserMetadata,
	metadataDialogHasInvalidUserMetadata,
	metadataDialogOperationalWarnings,
	metadataDialogUserMetadataWarnings,
} from "./metadataRewriteValidationState.js";
import {
	metadataDialogWithFormValues,
	type MetadataRewriteFormValues,
	metadataRewriteFormValues,
} from "./metadataRewriteValues.js";
import { confirmMetadata } from "./objectDetailSubmit.js";
import { useDialogFormSync } from "./useDialogFormSync.js";

export function MetadataRewriteDialog({ dialog }: { dialog: MetadataDialogState }): ReactElement {
	const form = useMetadataRewriteForm(dialog);
	const isSubmitting = useStore(form.store, (state) => state.isSubmitting);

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
					<DialogTitle>Rewrite metadata</DialogTitle>
					<DialogDescription>Update this object&apos;s headers and user metadata.</DialogDescription>
				</DialogHeader>
			</DialogFormHeaderGroup>
			<form.Subscribe selector={(state) => [state.values, state.canSubmit, state.isSubmitting] as const}>
				{([values, canSubmit, isSubmitting]) => {
					const currentDialog = metadataDialogWithFormValues(dialog, values);
					const userMetadataWarnings = metadataDialogUserMetadataWarnings(currentDialog);
					const blockingWarnings = metadataDialogOperationalWarnings(currentDialog);
					return (
						<>
							<DialogScrollableBody>
								<DescriptionList
									emphasis="value"
									items={[
										{
											label: "Object",
											value: <span className="min-w-0 max-w-full break-words">{dialog.key}</span>,
										},
									]}
								/>
								<Alert>
									<AlertTitle>Rewrites this object</AlertTitle>
									<AlertDescription>May change the ETag and create a new version.</AlertDescription>
								</Alert>
								<MetadataRewriteFields
									disabled={isSubmitting}
									dialog={dialog}
									form={form}
									userMetadataWarnings={userMetadataWarnings}
								/>
								{blockingWarnings.map((warning) => (
									<Alert key={warning} variant="destructive">
										<AlertDescription>{warning}</AlertDescription>
									</Alert>
								))}
							</DialogScrollableBody>
							<DialogFormFooter>
								<DialogFormCancelButton disabled={isSubmitting} />
								<Button
									aria-label={isSubmitting ? "Rewriting metadata" : "Rewrite metadata"}
									disabled={
										!canSubmit ||
										isSubmitting ||
										Boolean(metadataRewriteRestoreWarning(currentDialog.storageClass)) ||
										metadataDialogHasInvalidUserMetadata(currentDialog) ||
										metadataDialogHasDuplicateUserMetadata(currentDialog) ||
										!metadataDialogHasChanges(currentDialog)
									}
									type="submit"
								>
									{isSubmitting ? <Spinner data-icon="inline-start" /> : <Check data-icon="inline-start" />}
									{isSubmitting ? "Rewriting" : "Rewrite"}
								</Button>
							</DialogFormFooter>
						</>
					);
				}}
			</form.Subscribe>
		</form>
	);
}

interface MetadataRewriteFieldsProps {
	disabled: boolean;
	dialog: MetadataDialogState;
	form: MetadataRewriteFormApi;
	userMetadataWarnings: readonly string[];
}

export function MetadataRewriteFields({
	disabled,
	dialog,
	form,
	userMetadataWarnings,
}: MetadataRewriteFieldsProps): ReactElement {
	function updateField<K extends keyof MetadataRewriteFormValues>(name: K, value: MetadataRewriteFormValues[K]): void {
		setDialog((current) =>
			current.kind === "metadata" && current.key === dialog.key
				? { ...current, [name]: value, error: undefined }
				: current,
		);
	}

	return (
		<FieldGroup className="grid grid-cols-1 gap-3 sm:grid-cols-2">
			<MetadataRewriteTextFields disabled={disabled} form={form} updateField={updateField} />
			<MetadataRewriteUserMetadataField
				disabled={disabled}
				form={form}
				updateUserMetadata={(value) => updateField("userMetadata", value)}
				warnings={userMetadataWarnings}
			/>
		</FieldGroup>
	);
}

type MetadataTextFieldName = Exclude<keyof MetadataRewriteFormValues, "userMetadata">;

const METADATA_TEXT_FIELDS: ReadonlyArray<{
	id: string;
	label: string;
	name: MetadataTextFieldName;
}> = [
	{ id: "metadata-rewrite-content-type", label: "Content type", name: "contentType" },
	{
		id: "metadata-rewrite-content-disposition",
		label: "Content disposition",
		name: "contentDisposition",
	},
	{
		id: "metadata-rewrite-content-encoding",
		label: "Content encoding",
		name: "contentEncoding",
	},
	{ id: "metadata-rewrite-cache-control", label: "Cache control", name: "cacheControl" },
];

interface MetadataRewriteTextFieldsProps {
	disabled: boolean;
	form: MetadataRewriteFormApi;
	updateField: <K extends MetadataTextFieldName>(name: K, value: MetadataRewriteFormValues[K]) => void;
}

function MetadataRewriteTextFields({ disabled, form, updateField }: MetadataRewriteTextFieldsProps): ReactElement {
	return (
		<>
			{METADATA_TEXT_FIELDS.map(({ id, label, name }) => (
				<form.Field key={name} name={name}>
					{(field) => (
						<Field data-disabled={disabled || undefined}>
							<FieldLabel htmlFor={id}>{label}</FieldLabel>
							<Input
								aria-label={label}
								disabled={disabled}
								id={id}
								name={field.name}
								type="text"
								value={field.state.value}
								onBlur={field.handleBlur}
								onChange={(event) => {
									const value = event.currentTarget.value;
									field.handleChange(value);
									updateField(name, value);
								}}
							/>
						</Field>
					)}
				</form.Field>
			))}
		</>
	);
}

const USER_METADATA_FIELD_ID = "metadata-rewrite-user-metadata";
const USER_METADATA_ERROR_ID = "metadata-rewrite-user-metadata-error";

interface MetadataRewriteUserMetadataFieldProps {
	disabled: boolean;
	form: MetadataRewriteFormApi;
	updateUserMetadata: (value: string) => void;
	warnings: readonly string[];
}

function MetadataRewriteUserMetadataField({
	disabled,
	form,
	updateUserMetadata,
	warnings,
}: MetadataRewriteUserMetadataFieldProps): ReactElement {
	return (
		<form.Field name="userMetadata">
			{(field) => {
				const invalid = warnings.length > 0;
				return (
					<Field className="sm:col-span-2" data-disabled={disabled || undefined} data-invalid={invalid}>
						<FieldLabel htmlFor={USER_METADATA_FIELD_ID}>User metadata</FieldLabel>
						<Textarea
							aria-describedby={invalid ? USER_METADATA_ERROR_ID : undefined}
							aria-invalid={invalid}
							aria-label="User metadata"
							disabled={disabled}
							id={USER_METADATA_FIELD_ID}
							name={field.name}
							value={field.state.value}
							onBlur={field.handleBlur}
							onChange={(event) => {
								const value = event.currentTarget.value;
								field.handleChange(value);
								updateUserMetadata(value);
							}}
						/>
						<FieldError errors={warnings.map((message) => ({ message }))} id={USER_METADATA_ERROR_ID} />
					</Field>
				);
			}}
		</form.Field>
	);
}

export function useMetadataRewriteForm(dialog: MetadataDialogState) {
	const form = useForm({
		defaultValues: metadataRewriteFormValues(dialog),
		onSubmit: async () => {
			await confirmMetadata();
		},
	});
	useDialogFormSync(form, dialog, metadataRewriteFormValues);
	return form;
}

type MetadataRewriteFormApi = ReturnType<typeof useMetadataRewriteForm>;
