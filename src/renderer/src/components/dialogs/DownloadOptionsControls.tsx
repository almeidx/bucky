import type { ReactElement } from "react";
import { Checkbox } from "#components/ui/checkbox";
import type { DownloadPathLayout } from "../../../../shared/types.js";
import { Field, FieldContent, FieldDescription, FieldLabel } from "../ui/field.js";
import { NativeSelect, NativeSelectOption } from "../ui/native-select.js";
import { DownloadPreferenceControls } from "./DownloadPreferenceControls.js";
import type { DownloadConflictPolicy, DownloadDialogModel } from "./dialogContentState.js";
import type { DownloadDialogFormApi } from "./useDownloadDialogForm.js";

const DOWNLOAD_PATH_LAYOUT_ID = "download-keep-bucket-path";
const DOWNLOAD_PATH_LAYOUT_DESCRIPTION_ID = "download-keep-bucket-path-description";

interface DownloadOptionsControlsProps {
  disabled?: boolean;
  form: DownloadDialogFormApi;
  model: Pick<
    DownloadDialogModel,
    "conflictPolicyOptions" | "pathLayoutOption" | "showRememberDefault"
  >;
  onAlwaysAskChange(alwaysAsk: boolean): void;
  onConflictPolicyChange(policy: DownloadConflictPolicy): void;
  onPathLayoutChange(pathLayout: DownloadPathLayout): void;
  onRememberDefaultChange(rememberDefault: boolean): void;
}

export function DownloadOptionsControls({
  disabled = false,
  form,
  model,
  onAlwaysAskChange,
  onConflictPolicyChange,
  onPathLayoutChange,
  onRememberDefaultChange,
}: DownloadOptionsControlsProps): ReactElement {
  return (
    <>
      {model.pathLayoutOption && (
        <DownloadPathLayoutControl
          disabled={disabled}
          form={form}
          option={model.pathLayoutOption}
          onPathLayoutChange={onPathLayoutChange}
        />
      )}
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

interface DownloadPathLayoutControlProps {
  disabled?: boolean;
  form: DownloadDialogFormApi;
  option: NonNullable<DownloadDialogModel["pathLayoutOption"]>;
  onPathLayoutChange(pathLayout: DownloadPathLayout): void;
}

function DownloadPathLayoutControl({
  disabled = false,
  form,
  option,
  onPathLayoutChange,
}: DownloadPathLayoutControlProps): ReactElement {
  return (
    <form.Field name="pathLayout">
      {(field) => (
        <Field data-disabled={disabled || undefined} orientation="horizontal">
          <Checkbox
            aria-describedby={DOWNLOAD_PATH_LAYOUT_DESCRIPTION_ID}
            checked={field.state.value === "bucket"}
            disabled={disabled}
            id={DOWNLOAD_PATH_LAYOUT_ID}
            name={field.name}
            onBlur={field.handleBlur}
            onCheckedChange={(checked) => {
              const pathLayout: DownloadPathLayout = checked ? "bucket" : "selection";
              field.handleChange(pathLayout);
              onPathLayoutChange(pathLayout);
            }}
          />
          <FieldContent>
            <FieldLabel htmlFor={DOWNLOAD_PATH_LAYOUT_ID}>{option.label}</FieldLabel>
            <FieldDescription id={DOWNLOAD_PATH_LAYOUT_DESCRIPTION_ID}>
              {option.description}
            </FieldDescription>
          </FieldContent>
        </Field>
      )}
    </form.Field>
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
          <FieldLabel htmlFor="download-conflict-policy">If a file already exists</FieldLabel>
          <NativeSelect
            aria-label="If a file already exists"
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
