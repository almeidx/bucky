import type { ReactElement } from "react";
import { Checkbox } from "#components/ui/checkbox";
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "../ui/field.js";
import type { DownloadDialogFormApi } from "./useDownloadDialogForm.js";

interface DownloadPreferenceControlsProps {
  disabled?: boolean;
  form: DownloadDialogFormApi;
  showRememberDefault: boolean;
  onAlwaysAskChange(alwaysAsk: boolean): void;
  onRememberDefaultChange(rememberDefault: boolean): void;
}

export function DownloadPreferenceControls({
  disabled = false,
  form,
  showRememberDefault,
  onAlwaysAskChange,
  onRememberDefaultChange,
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
                    onRememberDefaultChange(rememberDefault);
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
                  onAlwaysAskChange(alwaysAsk);
                }}
              />
              <FieldLabel htmlFor="always-ask-download-destination">
                Always ask before downloads
              </FieldLabel>
            </Field>
          )}
        </form.Field>
      </FieldGroup>
    </FieldSet>
  );
}
