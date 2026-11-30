import { useForm, useStore } from "@tanstack/react-form";
import { Check } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import { Spinner } from "#components/ui/spinner";
import { formatCount } from "../../../../../shared/modelFormatting.js";
import { DialogClose, DialogDescription, DialogHeader, DialogTitle } from "../../../components/ui/dialog.js";
import { Field, FieldError, FieldGroup, FieldLabel } from "../../../components/ui/field.js";
import { Input } from "../../../components/ui/input.js";
import type { RowCeilingDialogState } from "../../../state/dialogState.js";
import { setDialog } from "../../../state/dialogStore.js";
import { DialogFormFooter } from "../../dialogs/DialogFormFooter.js";
import { DialogFormHeaderGroup } from "../../dialogs/DialogFormHeaderGroup.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "../../dialogs/DialogScrollableBody.js";
import { useDialogFormSync } from "../../dialogs/useDialogFormSync.js";
import {
	confirmRowSoftCeiling,
	isValidRowCeilingDialogFormValues,
	rowCeilingDialogFormValues,
} from "./rowSoftCeiling.js";

export function RowCeilingDialog({ dialog }: { dialog: RowCeilingDialogState }): ReactElement {
	const form = useRowCeilingDialogForm(dialog);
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
				if (!isValidRowCeilingDialogFormValues(dialog, form.state.values)) {
					event.currentTarget.querySelector<HTMLInputElement>("#row-soft-ceiling-input")?.focus();
					return;
				}
				void form.handleSubmit();
			}}
		>
			<DialogFormHeaderGroup error={dialog.error}>
				<DialogHeader>
					<DialogTitle>Load more rows?</DialogTitle>
					<DialogDescription>
						{formatCount(dialog.loadedCount)} rows are loaded. Loading more uses additional memory.
					</DialogDescription>
				</DialogHeader>
			</DialogFormHeaderGroup>
			<DialogScrollableBody>
				<FieldGroup>
					<RowCeilingDialogField dialog={dialog} form={form} />
				</FieldGroup>
			</DialogScrollableBody>
			<RowCeilingDialogActions dialog={dialog} form={form} />
		</form>
	);
}

interface RowCeilingDialogFieldProps {
	dialog: RowCeilingDialogState;
	form: RowCeilingDialogFormApi;
}

const ROW_CEILING_ERROR_ID = "row-soft-ceiling-error";

function rowCeilingErrorMessage(dialog: RowCeilingDialogState): string {
	if (dialog.loadedCount > dialog.ceiling) {
		return `Enter a number of at least ${formatCount(dialog.loadedCount)}.`;
	}
	return `Enter a number greater than ${formatCount(dialog.ceiling)}.`;
}

function RowCeilingDialogField({ dialog, form }: RowCeilingDialogFieldProps): ReactElement {
	const isSubmitting = useStore(form.store, (state) => state.isSubmitting);

	return (
		<form.Field name="nextCeiling">
			{(field) => {
				const isValid = isValidRowCeilingDialogFormValues(dialog, {
					nextCeiling: field.state.value,
				});

				return (
					<Field data-disabled={isSubmitting} data-invalid={!isValid}>
						<FieldLabel htmlFor="row-soft-ceiling-input">Maximum rows to load</FieldLabel>
						<Input
							aria-describedby={!isValid ? ROW_CEILING_ERROR_ID : undefined}
							aria-invalid={!isValid}
							disabled={isSubmitting}
							id="row-soft-ceiling-input"
							min={Math.max(dialog.loadedCount, dialog.ceiling + 1)}
							name={field.name}
							type="number"
							value={field.state.value}
							onBlur={field.handleBlur}
							onChange={(event) => {
								const nextCeiling = Number(event.currentTarget.value);
								field.handleChange(nextCeiling);
								setDialog((current) =>
									current.kind === "row-ceiling" &&
									current.ceiling === dialog.ceiling &&
									current.loadedCount === dialog.loadedCount
										? { ...current, error: undefined, nextCeiling }
										: current,
								);
							}}
						/>
						{!isValid && <FieldError id={ROW_CEILING_ERROR_ID}>{rowCeilingErrorMessage(dialog)}</FieldError>}
					</Field>
				);
			}}
		</form.Field>
	);
}

interface RowCeilingDialogActionsProps {
	dialog: RowCeilingDialogState;
	form: RowCeilingDialogFormApi;
}

function RowCeilingDialogActions({ dialog, form }: RowCeilingDialogActionsProps): ReactElement {
	return (
		<DialogFormFooter>
			<form.Subscribe selector={(state) => [state.values, state.canSubmit, state.isSubmitting] as const}>
				{([values, canSubmit, isSubmitting]) => (
					<>
						<DialogClose
							disabled={isSubmitting}
							render={<Button disabled={isSubmitting} type="button" variant="outline" />}
						>
							Keep current limit
						</DialogClose>
						<Button
							aria-label={isSubmitting ? "Saving row limit" : undefined}
							disabled={!canSubmit || isSubmitting || !isValidRowCeilingDialogFormValues(dialog, values)}
							type="submit"
						>
							{isSubmitting ? <Spinner data-icon="inline-start" /> : <Check data-icon="inline-start" />}
							{isSubmitting ? "Saving limit" : "Increase limit"}
						</Button>
					</>
				)}
			</form.Subscribe>
		</DialogFormFooter>
	);
}

function useRowCeilingDialogForm(dialog: RowCeilingDialogState) {
	const form = useForm({
		defaultValues: rowCeilingDialogFormValues(dialog),
		onSubmit: async () => {
			await confirmRowSoftCeiling();
		},
	});
	useDialogFormSync(form, dialog, rowCeilingDialogFormValues);
	return form;
}

type RowCeilingDialogFormApi = ReturnType<typeof useRowCeilingDialogForm>;
