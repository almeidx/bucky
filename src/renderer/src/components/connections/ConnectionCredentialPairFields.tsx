import type { ReactElement } from "react";
import { Field, FieldGroup, FieldLabel } from "../ui/field.js";
import { Input } from "../ui/input.js";
import { ConnectionFieldError, connectionFieldHasError } from "./ConnectionFieldError.js";
import { ConnectionSensitiveInput } from "./ConnectionSensitiveInput.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionCredentialPairFieldsProps {
  form: ConnectionFormApi;
  requiresCredentialPair: boolean;
}

export function ConnectionCredentialPairFields({
  form,
  requiresCredentialPair,
}: ConnectionCredentialPairFieldsProps): ReactElement {
  return (
    <FieldGroup className="grid grid-cols-1 gap-4 @xl/field-group:grid-cols-2">
      <form.Field name="accessKeyId">
        {(field) => {
          const errorId = "connection-access-key-id-error";
          const invalid = connectionFieldHasError(field.state.meta.errors);
          return (
            <Field data-invalid={invalid || undefined}>
              <FieldLabel
                className={
                  requiresCredentialPair
                    ? "after:ml-0.5 after:text-destructive after:content-['*']"
                    : undefined
                }
                htmlFor="connection-access-key-id"
              >
                Access key ID
              </FieldLabel>
              <Input
                aria-describedby={invalid ? errorId : undefined}
                aria-invalid={invalid || undefined}
                autoCapitalize="none"
                autoComplete="off"
                autoCorrect="off"
                id="connection-access-key-id"
                name={field.name}
                placeholder="Access key ID"
                required={requiresCredentialPair}
                spellCheck={false}
                value={field.state.value}
                onChange={(event) => field.handleChange(event.currentTarget.value)}
              />
              <ConnectionFieldError errors={field.state.meta.errors} id={errorId} />
            </Field>
          );
        }}
      </form.Field>
      <form.Field name="secretAccessKey">
        {(field) => {
          const errorId = "connection-secret-access-key-error";
          const invalid = connectionFieldHasError(field.state.meta.errors);
          return (
            <Field data-invalid={invalid || undefined}>
              <FieldLabel
                className={
                  requiresCredentialPair
                    ? "after:ml-0.5 after:text-destructive after:content-['*']"
                    : undefined
                }
                htmlFor="connection-secret-access-key"
              >
                Secret access key
              </FieldLabel>
              <ConnectionSensitiveInput
                aria-describedby={invalid ? errorId : undefined}
                aria-invalid={invalid || undefined}
                autoComplete="off"
                id="connection-secret-access-key"
                name={field.name}
                placeholder="Secret access key"
                required={requiresCredentialPair}
                value={field.state.value}
                visibilityLabel="secret access key"
                onChange={(event) => field.handleChange(event.currentTarget.value)}
              />
              <ConnectionFieldError errors={field.state.meta.errors} id={errorId} />
            </Field>
          );
        }}
      </form.Field>
    </FieldGroup>
  );
}
