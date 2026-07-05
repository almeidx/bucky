import { type ReactElement } from "react";
import { MAX_SIGV4_PRESIGN_SECONDS } from "../../../../shared/constants.js";
import { Input } from "../ui/input.js";
import {
  presignExpiryDialogValue,
  presignExpiryFieldValue,
  type PresignDialogFormApi,
} from "./usePresignDialogForm.js";

interface PresignDialogFieldsProps {
  form: PresignDialogFormApi;
  onExpiresChange(expires: number): void;
  onFilenameChange(filename: string): void;
}

export function PresignDialogFields({
  form,
  onExpiresChange,
  onFilenameChange,
}: PresignDialogFieldsProps): ReactElement {
  return (
    <>
      <form.Field name="expires">
        {(field) => (
          <Input
            aria-label="Expiration seconds"
            max={MAX_SIGV4_PRESIGN_SECONDS}
            min={1}
            name={field.name}
            step={1}
            type="number"
            value={field.state.value}
            onBlur={field.handleBlur}
            onChange={(event) => {
              const value = presignExpiryFieldValue(event.currentTarget.value);
              field.handleChange(value);
              onExpiresChange(presignExpiryDialogValue(value));
            }}
          />
        )}
      </form.Field>
      <form.Field name="filename">
        {(field) => (
          <Input
            aria-label="Download filename"
            name={field.name}
            value={field.state.value}
            onBlur={field.handleBlur}
            onChange={(event) => {
              const value = event.currentTarget.value;
              field.handleChange(value);
              onFilenameChange(value);
            }}
          />
        )}
      </form.Field>
    </>
  );
}
