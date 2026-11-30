import { useStore } from "@tanstack/react-form";
import { Check } from "lucide-react";
import { useRef, type ReactElement } from "react";
import { escapeKeyForDisplay } from "../../../../../shared/modelTextEscaping.js";
import type { ObjectRow, RemoteConflictPolicy } from "../../../../../shared/types.js";
import { DescriptionList } from "../../../components/DescriptionList.js";
import { Alert, AlertDescription, AlertTitle } from "../../../components/ui/alert.js";
import { Button } from "../../../components/ui/button.js";
import { DialogDescription, DialogHeader, DialogTitle } from "../../../components/ui/dialog.js";
import {
	Field,
	FieldDescription,
	FieldError,
	FieldGroup,
	FieldLabel,
	FieldTitle,
} from "../../../components/ui/field.js";
import { Input } from "../../../components/ui/input.js";
import { Spinner } from "../../../components/ui/spinner.js";
import { ToggleGroup, ToggleGroupItem } from "../../../components/ui/toggle-group.js";
import type { RenameDialogState } from "../../../state/dialogState.js";
import { DialogFormCancelButton } from "../../dialogs/DialogFormCancelButton.js";
import { DialogFormFooter } from "../../dialogs/DialogFormFooter.js";
import { DialogFormHeaderGroup } from "../../dialogs/DialogFormHeaderGroup.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "../../dialogs/DialogScrollableBody.js";
import { updateRenameDialogField } from "./objectRename.js";
import type { RenameDialogFormApi } from "./RenameDialog.js";
import {
	isRenameDisabled,
	renameDialogWithFormValues,
	singleObjectRenameDestinationKey,
	singleObjectRenameNameError,
} from "./renameDialogState.js";

interface SingleObjectRenameDialogProps {
	dialog: RenameDialogState;
	form: RenameDialogFormApi;
	singleObject: ObjectRow;
}

export function SingleObjectRenameDialog({ dialog, form, singleObject }: SingleObjectRenameDialogProps): ReactElement {
	const isSubmitting = useStore(form.store, (state) => state.isSubmitting);
	const pendingFocusRef = useRef<HTMLHeadingElement>(null);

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
				pendingFocusRef.current?.focus();
				void form.handleSubmit();
			}}
		>
			<DialogFormHeaderGroup error={dialog.error}>
				<DialogHeader>
					<DialogTitle ref={pendingFocusRef} tabIndex={-1}>
						Rename File
					</DialogTitle>
					<DialogDescription>S3 renames copy to the new key, then delete the original.</DialogDescription>
				</DialogHeader>
			</DialogFormHeaderGroup>
			<DialogScrollableBody>
				<SingleObjectRenameSummary dialog={dialog} singleObject={singleObject} />
				<SingleObjectRenameFields dialog={dialog} disabled={isSubmitting} form={form} />
				<SingleObjectRenameOverwriteWarning dialog={dialog} />
			</DialogScrollableBody>
			<DialogFormFooter>
				<DialogFormCancelButton disabled={isSubmitting} />
				<form.Subscribe selector={(state) => [state.values, state.canSubmit, state.isSubmitting] as const}>
					{([values, canSubmit, isSubmitting]) => (
						<Button
							aria-label={isSubmitting ? "Renaming file" : "Rename file"}
							disabled={!canSubmit || isSubmitting || isRenameDisabled(renameDialogWithFormValues(dialog, values))}
							type="submit"
						>
							{isSubmitting ? <Spinner data-icon="inline-start" /> : <Check data-icon="inline-start" />}
							{isSubmitting ? "Renaming" : "Rename"}
						</Button>
					)}
				</form.Subscribe>
			</DialogFormFooter>
		</form>
	);
}

interface SingleObjectRenameFieldsProps {
	disabled: boolean;
	dialog: RenameDialogState;
	form: RenameDialogFormApi;
}

function SingleObjectRenameFields({ disabled, dialog, form }: SingleObjectRenameFieldsProps): ReactElement {
	return (
		<FieldGroup>
			<SingleObjectRenameNameField disabled={disabled} dialog={dialog} form={form} />
			<SingleObjectRenameConflictPolicyField disabled={disabled} dialog={dialog} form={form} />
		</FieldGroup>
	);
}

interface SingleObjectRenameConflictPolicyFieldProps {
	disabled: boolean;
	dialog: RenameDialogState;
	form: RenameDialogFormApi;
}

function SingleObjectRenameConflictPolicyField({
	disabled,
	dialog,
	form,
}: SingleObjectRenameConflictPolicyFieldProps): ReactElement {
	return (
		<form.Field name="remoteConflictPolicy">
			{(field) => (
				<Field data-disabled={disabled}>
					<FieldTitle id="single-object-rename-conflict-policy-label">If the new key exists</FieldTitle>
					<ToggleGroup
						aria-labelledby="single-object-rename-conflict-policy-label"
						className="w-full"
						disabled={disabled}
						value={[singleObjectConflictChoice(field.state.value)]}
						variant="outline"
						onBlur={field.handleBlur}
						onValueChange={(values) => {
							const remoteConflictPolicy = values[0];
							if (remoteConflictPolicy !== "cancel" && remoteConflictPolicy !== "overwrite") {
								return;
							}
							field.handleChange(remoteConflictPolicy);
							updateRenameDialogField(dialog, "remoteConflictPolicy", remoteConflictPolicy);
						}}
					>
						<ToggleGroupItem className="min-w-0 flex-1" value="cancel">
							Cancel rename
						</ToggleGroupItem>
						<ToggleGroupItem className="min-w-0 flex-1" value="overwrite">
							Replace existing
						</ToggleGroupItem>
					</ToggleGroup>
				</Field>
			)}
		</form.Field>
	);
}

interface SingleObjectRenameOverwriteWarningProps {
	dialog: RenameDialogState;
}

function SingleObjectRenameOverwriteWarning({ dialog }: SingleObjectRenameOverwriteWarningProps): ReactElement | null {
	if (dialog.remoteConflictPolicy !== "overwrite") {
		return null;
	}

	return (
		<Alert variant="destructive">
			<AlertTitle>Existing object may be replaced</AlertTitle>
			<AlertDescription>Overwrite replaces any object already at the new key.</AlertDescription>
		</Alert>
	);
}

interface SingleObjectRenameSummaryProps {
	dialog: RenameDialogState;
	singleObject: ObjectRow;
}

function SingleObjectRenameSummary({ dialog, singleObject }: SingleObjectRenameSummaryProps): ReactElement {
	return (
		<DescriptionList
			emphasis="value"
			items={[
				{
					label: "Current key → new key",
					value: (
						<span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
							<span className="break-all">{escapeKeyForDisplay(singleObject.key)}</span>
							<span aria-hidden="true">→</span>
							<span className="break-all">
								{escapeKeyForDisplay(singleObjectRenameDestinationKey(dialog, singleObject))}
							</span>
						</span>
					),
				},
			]}
		/>
	);
}

function singleObjectConflictChoice(policy: RemoteConflictPolicy): "cancel" | "overwrite" {
	return policy === "overwrite" ? "overwrite" : "cancel";
}

const SINGLE_OBJECT_RENAME_DESCRIPTION_ID = "single-object-rename-name-description";
const SINGLE_OBJECT_RENAME_ERROR_ID = "single-object-rename-name-error";

interface SingleObjectRenameNameFieldProps {
	disabled: boolean;
	dialog: RenameDialogState;
	form: RenameDialogFormApi;
}

export function SingleObjectRenameNameField({
	disabled,
	dialog,
	form,
}: SingleObjectRenameNameFieldProps): ReactElement {
	return (
		<form.Field name="singleObjectName">
			{(field) => {
				const error = singleObjectRenameNameError(dialog, field.state.value);
				const invalid = error !== undefined;
				const unchanged =
					!invalid &&
					isRenameDisabled(
						renameDialogWithFormValues(dialog, {
							...form.state.values,
							singleObjectName: field.state.value,
						}),
					);
				const describedBy = invalid
					? SINGLE_OBJECT_RENAME_ERROR_ID
					: unchanged
						? SINGLE_OBJECT_RENAME_DESCRIPTION_ID
						: undefined;
				return (
					<Field data-disabled={disabled} data-invalid={invalid}>
						<FieldLabel htmlFor="single-object-rename-name">New name</FieldLabel>
						<Input
							aria-describedby={describedBy}
							aria-invalid={invalid}
							disabled={disabled}
							id="single-object-rename-name"
							name={field.name}
							value={field.state.value}
							onBlur={field.handleBlur}
							onChange={(event) => {
								const singleObjectName = event.currentTarget.value;
								field.handleChange(singleObjectName);
								updateRenameDialogField(dialog, "singleObjectName", singleObjectName);
							}}
						/>
						{error ? (
							<FieldError id={SINGLE_OBJECT_RENAME_ERROR_ID}>{error}</FieldError>
						) : unchanged ? (
							<FieldDescription id={SINGLE_OBJECT_RENAME_DESCRIPTION_ID}>
								Enter a different file name to make a change.
							</FieldDescription>
						) : null}
					</Field>
				);
			}}
		</form.Field>
	);
}
