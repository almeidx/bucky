import { type ReactElement } from "react";
import { Field, FieldLabel } from "../ui/field.js";
import { NativeSelect, NativeSelectOption } from "../ui/native-select.js";
import { DownloadPreferenceControls } from "./DownloadPreferenceControls.js";
import { type DownloadConflictPolicy, type DownloadDialogModel } from "./dialogContentState.js";
import { type DownloadDialogFormApi } from "./useDownloadDialogForm.js";

interface DownloadOptionsControlsProps {
  form: DownloadDialogFormApi;
  model: Pick<DownloadDialogModel, "conflictPolicyOptions" | "showRememberDefault">;
  onAlwaysAskChange(alwaysAsk: boolean): void;
  onConflictPolicyChange(policy: DownloadConflictPolicy): void;
  onRememberDefaultChange(rememberDefault: boolean): void;
}

export function DownloadOptionsControls({
  form,
  model,
  onAlwaysAskChange,
  onConflictPolicyChange,
  onRememberDefaultChange,
}: DownloadOptionsControlsProps): ReactElement {
  return (
    <>
      <DownloadConflictPolicyControl
        form={form}
        options={model.conflictPolicyOptions}
        onConflictPolicyChange={onConflictPolicyChange}
      />
      <DownloadPreferenceControls
        form={form}
        showRememberDefault={model.showRememberDefault}
        onAlwaysAskChange={onAlwaysAskChange}
        onRememberDefaultChange={onRememberDefaultChange}
      />
    </>
  );
}

interface DownloadConflictPolicyControlProps {
  form: DownloadDialogFormApi;
  options: DownloadDialogModel["conflictPolicyOptions"];
  onConflictPolicyChange(policy: DownloadConflictPolicy): void;
}

export function DownloadConflictPolicyControl({
  form,
  options,
  onConflictPolicyChange,
}: DownloadConflictPolicyControlProps): ReactElement {
  return (
    <form.Field name="conflictPolicy">
      {(field) => (
        <Field>
          <FieldLabel htmlFor="download-conflict-policy">Local conflict policy</FieldLabel>
          <NativeSelect
            aria-label="Local conflict policy"
            id="download-conflict-policy"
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
