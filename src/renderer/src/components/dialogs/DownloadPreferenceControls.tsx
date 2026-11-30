import type { ReactElement } from "react";
import { Checkbox } from "#components/ui/checkbox";
import type { DownloadDialogState } from "../../state/dialogStore.js";
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "../ui/field.js";
import { updateDownloadDialogField } from "./dialogContentState.js";
import type { DownloadDialogFormApi } from "./useDownloadDialogForm.js";

interface DownloadPreferenceControlsProps {
	disabled?: boolean;
	dialog: DownloadDialogState;
	form: DownloadDialogFormApi;
	showRememberDefault: boolean;
}

export function DownloadPreferenceControls({
	disabled = false,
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
