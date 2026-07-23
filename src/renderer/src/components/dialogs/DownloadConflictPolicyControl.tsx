import { type ReactElement } from "react";
import { Field, FieldLabel } from "../ui/field.js";
import { NativeSelect, NativeSelectOption } from "../ui/native-select.js";
import type { DownloadConflictPolicy, DownloadDialogModel } from "./dialogContentState.js";
import type { DownloadDialogFormApi } from "./useDownloadDialogForm.js";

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
