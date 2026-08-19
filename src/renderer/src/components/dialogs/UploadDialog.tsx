import { useForm, useStore } from "@tanstack/react-form";
import { Upload } from "lucide-react";
import { type ReactElement, useEffect } from "react";
import { type UploadRequest } from "../../../../shared/types.js";
import { pluralize } from "../../formatters.js";
import { PreviewItemList } from "../PreviewItemList.js";
import { Button } from "../ui/button.js";
import { DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { Field, FieldGroup, FieldLabel } from "../ui/field.js";
import { NativeSelect, NativeSelectOption } from "../ui/native-select.js";
import { Spinner } from "../ui/spinner.js";
import { DialogFormCancelButton } from "./DialogFormCancelButton.js";
import { DialogFormFooter } from "./DialogFormFooter.js";
import { DialogFormHeaderGroup } from "./DialogFormHeaderGroup.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "./DialogScrollableBody.js";

export function UploadDialog({
  bucket,
  conflictPolicy,
  error,
  paths,
  prefix,
  confirmUpload,
  onConflictPolicyChange,
}: {
  bucket: string;
  conflictPolicy: UploadRequest["conflictPolicy"];
  error?: string;
  paths: string[];
  prefix: string;
  confirmUpload(): void | Promise<void>;
  onConflictPolicyChange(policy: UploadRequest["conflictPolicy"]): void;
}): ReactElement {
  const form = useUploadDialogForm({ conflictPolicy, confirmUpload });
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
        void form.handleSubmit();
      }}
    >
      <DialogFormHeaderGroup error={error}>
        <DialogHeader>
          <DialogTitle>Upload</DialogTitle>
          <DialogDescription>
            Upload {pluralize(paths.length, "local item")} to {bucket}
            {prefix ? ` under ${prefix}` : ""}.
          </DialogDescription>
        </DialogHeader>
      </DialogFormHeaderGroup>
      <DialogScrollableBody>
        <PreviewItemList
          aria-label="Items to upload"
          items={[
            ...paths.slice(0, 6),
            ...(paths.length > 6 ? [`${paths.length - 6} more item(s)`] : []),
          ]}
        />
        <FieldGroup>
          <form.Field name="conflictPolicy">
            {(field) => (
              <Field>
                <FieldLabel htmlFor="upload-remote-conflict-policy">
                  Remote conflict policy
                </FieldLabel>
                <NativeSelect
                  aria-label="Remote conflict policy"
                  id="upload-remote-conflict-policy"
                  name={field.name}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => {
                    const policy = event.currentTarget.value as UploadRequest["conflictPolicy"];
                    field.handleChange(policy);
                    onConflictPolicyChange(policy);
                  }}
                >
                  <NativeSelectOption value="overwrite">
                    Overwrite remote objects
                  </NativeSelectOption>
                  <NativeSelectOption value="skip">Skip remote objects</NativeSelectOption>
                  <NativeSelectOption value="cancel">Cancel conflicting uploads</NativeSelectOption>
                </NativeSelect>
              </Field>
            )}
          </form.Field>
        </FieldGroup>
      </DialogScrollableBody>
      <DialogFormFooter>
        <DialogFormCancelButton disabled={isSubmitting} />
        <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting] as const}>
          {([canSubmit, isSubmitting]) => (
            <Button
              aria-label={isSubmitting ? "Starting upload" : "Start upload"}
              disabled={!canSubmit || isSubmitting}
              type="submit"
            >
              {isSubmitting ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Upload data-icon="inline-start" />
              )}
              {isSubmitting ? "Starting" : "Start"}
            </Button>
          )}
        </form.Subscribe>
      </DialogFormFooter>
    </form>
  );
}

export interface UploadDialogFormValues {
  conflictPolicy: UploadRequest["conflictPolicy"];
}

interface UseUploadDialogFormOptions {
  conflictPolicy: UploadRequest["conflictPolicy"];
  confirmUpload(): void | Promise<void>;
}

export function useUploadDialogForm({ conflictPolicy, confirmUpload }: UseUploadDialogFormOptions) {
  const form = useForm({
    defaultValues: uploadDialogFormValues(conflictPolicy),
    onSubmit: async () => {
      await confirmUpload();
    },
  });

  useEffect(() => {
    if (form.state.values.conflictPolicy !== conflictPolicy) {
      form.setFieldValue("conflictPolicy", conflictPolicy);
    }
  }, [conflictPolicy, form]);

  return form;
}

function uploadDialogFormValues(
  conflictPolicy: UploadRequest["conflictPolicy"],
): UploadDialogFormValues {
  return { conflictPolicy };
}
