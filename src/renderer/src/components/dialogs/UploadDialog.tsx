import { Upload } from "lucide-react";
import { type ReactElement } from "react";
import type { UploadRequest } from "../../../../shared/types.js";
import { pluralize } from "../../formatters.js";
import { AppButton } from "../ui/AppButton.js";
import { NativeSelect } from "../ui/native-select.js";
import { useUploadDialogForm } from "./useUploadDialogForm.js";

export function UploadDialog({
  bucket,
  conflictPolicy,
  paths,
  prefix,
  confirmUpload,
  onConflictPolicyChange,
}: {
  bucket: string;
  conflictPolicy: UploadRequest["conflictPolicy"];
  paths: string[];
  prefix: string;
  confirmUpload(): void | Promise<void>;
  onConflictPolicyChange(policy: UploadRequest["conflictPolicy"]): void;
}): ReactElement {
  const form = useUploadDialogForm({ conflictPolicy, confirmUpload });

  return (
    <form
      className="dialog-stack"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <h2>Upload</h2>
      <p>
        Upload {pluralize(paths.length, "local item")} to {bucket}
        {prefix ? ` under ${prefix}` : ""}.
      </p>
      <ul>
        {paths.slice(0, 6).map((path, index) => (
          <li key={`${index}:${path}`}>{path}</li>
        ))}
        {paths.length > 6 && <li>{paths.length - 6} more item(s)</li>}
      </ul>
      <form.Field name="conflictPolicy">
        {(field) => (
          <NativeSelect
            aria-label="Remote conflict policy"
            name={field.name}
            value={field.state.value}
            onBlur={field.handleBlur}
            onChange={(event) => {
              const policy = event.currentTarget.value as UploadRequest["conflictPolicy"];
              field.handleChange(policy);
              onConflictPolicyChange(policy);
            }}
          >
            <option value="overwrite">Overwrite remote objects</option>
            <option value="skip">Skip remote objects</option>
            <option value="cancel">Cancel conflicting uploads</option>
          </NativeSelect>
        )}
      </form.Field>
      <AppButton aria-label="Start upload" type="submit">
        <Upload />
        Start
      </AppButton>
    </form>
  );
}
