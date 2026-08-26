import type { ReactElement } from "react";
import { Field, FieldLabel } from "../ui/field.js";
import { NativeSelect, NativeSelectOption } from "../ui/native-select.js";
import { DownloadPreferenceControls } from "./DownloadPreferenceControls.js";
import type { DownloadConflictPolicy, DownloadDialogModel } from "./dialogContentState.js";
import type { DownloadDialogFormApi } from "./useDownloadDialogForm.js";

interface DownloadOptionsControlsProps {
  disabled?: boolean;
  form: DownloadDialogFormApi;
  model: Pick<DownloadDialogModel, "conflictPolicyOptions" | "showRememberDefault">;
  onAlwaysAskChange(alwaysAsk: boolean): void;
  onConflictPolicyChange(policy: DownloadConflictPolicy): void;
  onRememberDefaultChange(rememberDefault: boolean): void;
}

export function DownloadOptionsControls({
  disabled = false,
  form,
  model,
  onAlwaysAskChange,
  onConflictPolicyChange,
  onRememberDefaultChange,
}: DownloadOptionsControlsProps): ReactElement {
  return (
    <>
      <DownloadConflictPolicyControl
        disabled={disabled}
        form={form}
        options={model.conflictPolicyOptions}
        onConflictPolicyChange={onConflictPolicyChange}
      />
      <DownloadPreferenceControls
        disabled={disabled}
        form={form}
        showRememberDefault={model.showRememberDefault}
        onAlwaysAskChange={onAlwaysAskChange}
        onRememberDefaultChange={onRememberDefaultChange}
      />
    </>
  );
}

interface DownloadConflictPolicyControlProps {
  disabled?: boolean;
  form: DownloadDialogFormApi;
  options: DownloadDialogModel["conflictPolicyOptions"];
  onConflictPolicyChange(policy: DownloadConflictPolicy): void;
}

function DownloadConflictPolicyControl({
  disabled = false,
  form,
  options,
  onConflictPolicyChange,
}: DownloadConflictPolicyControlProps): ReactElement {
  return (
    <form.Field name="conflictPolicy">
      {(field) => (
        <Field data-disabled={disabled || undefined}>
          <FieldLabel htmlFor="download-conflict-policy">Local conflict policy</FieldLabel>
          <NativeSelect
            aria-label="Local conflict policy"
            id="download-conflict-policy"
            disabled={disabled}
            name={field.name}
            value={field.state.value}
            onBlur={field.handleBlur}
            onChange={(event) => {
              const policy = event.currentTarget.value as DownloadConflictPolicy;
              field.handleChange(policy);
              onConflictPolicyChange(policy);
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
