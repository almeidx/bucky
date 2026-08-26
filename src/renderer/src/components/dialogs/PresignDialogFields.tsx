import type { ReactElement } from "react";
import { MAX_SIGV4_PRESIGN_SECONDS } from "../../../../shared/constants.js";
import { formatCount } from "../../../../shared/modelFormatting.js";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "../ui/field.js";
import { Input } from "../ui/input.js";
import {
  presignExpiryDialogValue,
  presignExpiryErrorMessage,
  presignExpiryFieldValue,
  type PresignDialogFormApi,
} from "./usePresignDialogForm.js";

const PRESIGN_EXPIRY_DESCRIPTION_ID = "presign-expiration-seconds-description";
const PRESIGN_EXPIRY_ERROR_ID = "presign-expiration-seconds-error";

interface PresignDialogFieldsProps {
  disabled: boolean;
  form: PresignDialogFormApi;
  onExpiresChange(expires: number): void;
  onFilenameChange(filename: string): void;
}

export function PresignDialogFields({
  disabled,
  form,
  onExpiresChange,
  onFilenameChange,
}: PresignDialogFieldsProps): ReactElement {
  return (
    <FieldGroup>
      <form.Field name="expires">
        {(field) => {
          const error = presignExpiryErrorMessage(field.state.value);
          return (
            <Field data-disabled={disabled || undefined} data-invalid={Boolean(error)}>
              <FieldLabel htmlFor="presign-expiration-seconds">Expiration seconds</FieldLabel>
              <Input
                aria-describedby={
                  error
                    ? `${PRESIGN_EXPIRY_DESCRIPTION_ID} ${PRESIGN_EXPIRY_ERROR_ID}`
                    : PRESIGN_EXPIRY_DESCRIPTION_ID
                }
                aria-invalid={Boolean(error)}
                aria-label="Expiration seconds"
                disabled={disabled}
                id="presign-expiration-seconds"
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
              <FieldDescription id={PRESIGN_EXPIRY_DESCRIPTION_ID}>
                Whole seconds from 1 to {formatCount(MAX_SIGV4_PRESIGN_SECONDS)} (7 days).
              </FieldDescription>
              {error && <FieldError id={PRESIGN_EXPIRY_ERROR_ID}>{error}</FieldError>}
            </Field>
          );
        }}
      </form.Field>
      <form.Field name="filename">
        {(field) => (
          <Field data-disabled={disabled || undefined}>
            <FieldLabel htmlFor="presign-download-filename">Download filename</FieldLabel>
            <Input
              aria-label="Download filename"
              disabled={disabled}
              id="presign-download-filename"
              name={field.name}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => {
                const value = event.currentTarget.value;
                field.handleChange(value);
                onFilenameChange(value);
              }}
            />
          </Field>
        )}
      </form.Field>
    </FieldGroup>
  );
}
