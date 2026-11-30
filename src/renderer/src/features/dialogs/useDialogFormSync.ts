import { useEffect } from "react";

interface SyncedForm<Values> {
	state: { values: Values };
	setFieldValue: (field: never, value: never) => void;
}

/**
 * Keeps a dialog's form showing what the dialog state in the store holds. The
 * fields write each edit to the store themselves; this copies back whatever
 * else changed the dialog there, such as a destination picked in a file
 * chooser. `formValues` projects the dialog onto the form's fields.
 */
export function useDialogFormSync<Dialog, Values extends object>(
	form: SyncedForm<Values>,
	dialog: Dialog,
	formValues: (dialog: Dialog) => Values,
): void {
	useEffect(() => {
		const values = formValues(dialog);
		for (const field of Object.keys(values) as (keyof Values)[]) {
			if (!Object.is(form.state.values[field], values[field])) {
				form.setFieldValue(field as never, values[field] as never);
			}
		}
	}, [dialog, form, formValues]);
}
