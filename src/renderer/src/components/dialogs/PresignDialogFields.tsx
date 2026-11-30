import type { ReactElement } from "react";
import { MAX_SIGV4_PRESIGN_SECONDS } from "../../../../shared/constants.js";
import { formatCount } from "../../../../shared/modelFormatting.js";
import type { PresignDialogState } from "../../state/dialogState.js";
import { setDialog } from "../../state/dialogStore.js";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "../ui/field.js";
import { Input } from "../ui/input.js";
import {
	presignExpiryDialogValue,
	presignExpiryErrorMessage,
	presignExpiryFieldValue,
	type PresignDialogFormApi,
} from "./usePresignDialogForm.js";

const PRESIGN_EXPIRY_DESCRIPTION_ID = "presign-expiration-seconds-description";
const PRESIGN_EXPIRY_ERROR_ID = "presign-expiration-seconds-error";

interface PresignDialogFieldsProps {
	disabled: boolean;
	dialog: PresignDialogState;
	form: PresignDialogFormApi;
}

export function PresignDialogFields({ disabled, dialog, form }: PresignDialogFieldsProps): ReactElement {
	function updateField(patch: Pick<PresignDialogState, "expires"> | Pick<PresignDialogState, "filename">): void {
		setDialog((current) =>
			current.kind === "presign" &&
			current.source.tabId === dialog.source.tabId &&
			current.source.connectionId === dialog.source.connectionId &&
			current.source.bucket === dialog.source.bucket &&
			current.source.prefix === dialog.source.prefix &&
			current.key === dialog.key
				? { ...current, ...patch, error: undefined, requestRevision: undefined, result: undefined }
				: current,
		);
	}

	return (
		<FieldGroup>
			<form.Field name="expires">
				{(field) => {
					const error = presignExpiryErrorMessage(field.state.value);
					return (
						<Field data-disabled={disabled || undefined} data-invalid={Boolean(error)}>
							<FieldLabel htmlFor="presign-expiration-seconds">Expiration seconds</FieldLabel>
							<Input
								aria-describedby={
									error ? `${PRESIGN_EXPIRY_DESCRIPTION_ID} ${PRESIGN_EXPIRY_ERROR_ID}` : PRESIGN_EXPIRY_DESCRIPTION_ID
								}
								aria-invalid={Boolean(error)}
								aria-label="Expiration seconds"
								disabled={disabled}
								id="presign-expiration-seconds"
								max={MAX_SIGV4_PRESIGN_SECONDS}
								min={1}
								name={field.name}
								step={1}
								type="number"
								value={field.state.value}
								onBlur={field.handleBlur}
								onChange={(event) => {
									const value = presignExpiryFieldValue(event.currentTarget.value);
									field.handleChange(value);
									updateField({ expires: presignExpiryDialogValue(value) });
								}}
							/>
							<FieldDescription id={PRESIGN_EXPIRY_DESCRIPTION_ID}>
								Whole seconds from 1 to {formatCount(MAX_SIGV4_PRESIGN_SECONDS)} (7 days).
							</FieldDescription>
							{error && <FieldError id={PRESIGN_EXPIRY_ERROR_ID}>{error}</FieldError>}
						</Field>
					);
				}}
			</form.Field>
			<form.Field name="filename">
				{(field) => (
					<Field data-disabled={disabled || undefined}>
						<FieldLabel htmlFor="presign-download-filename">Download filename</FieldLabel>
						<Input
							aria-label="Download filename"
							disabled={disabled}
							id="presign-download-filename"
							name={field.name}
							value={field.state.value}
							onBlur={field.handleBlur}
							onChange={(event) => {
								const value = event.currentTarget.value;
								field.handleChange(value);
								updateField({ filename: value });
							}}
						/>
					</Field>
				)}
			</form.Field>
		</FieldGroup>
	);
}
