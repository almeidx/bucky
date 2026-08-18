import type { ReactElement } from "react";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "../ui/field.js";
import { Input } from "../ui/input.js";
import { ConnectionFieldError, connectionFieldHasError } from "./ConnectionFieldError.js";
import { ConnectionSensitiveInput } from "./ConnectionSensitiveInput.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionSessionCredentialFieldsProps {
  form: ConnectionFormApi;
}

export function ConnectionSessionCredentialFields({
  form,
}: ConnectionSessionCredentialFieldsProps): ReactElement {
  return (
    <FieldGroup className="grid grid-cols-1 gap-4 @xl/field-group:grid-cols-2">
      <form.Field name="sessionToken">
        {(field) => {
          const errorId = "connection-session-token-error";
          const invalid = connectionFieldHasError(field.state.meta.errors);
          return (
            <Field data-invalid={invalid || undefined}>
              <FieldLabel htmlFor="connection-session-token">Session token</FieldLabel>
              <ConnectionSensitiveInput
                aria-describedby={describedBy(
                  "connection-session-token-description",
                  invalid,
                  errorId,
                )}
                aria-invalid={invalid || undefined}
                autoComplete="off"
                id="connection-session-token"
                name={field.name}
                placeholder="Session token"
                value={field.state.value}
                visibilityLabel="session token"
                onChange={(event) => field.handleChange(event.currentTarget.value)}
              />
              <FieldDescription id="connection-session-token-description">
                Required when an expiration is entered.
              </FieldDescription>
              <ConnectionFieldError errors={field.state.meta.errors} id={errorId} />
            </Field>
          );
        }}
      </form.Field>
      <form.Field name="sessionExpiresAt">
        {(field) => {
          const errorId = "connection-session-expires-at-error";
          const invalid = connectionFieldHasError(field.state.meta.errors);
          return (
            <Field data-invalid={invalid || undefined}>
              <FieldLabel htmlFor="connection-session-expires-at">Session expires at</FieldLabel>
              <Input
                aria-describedby={describedBy(
                  "connection-session-expires-at-description",
                  invalid,
                  errorId,
                )}
                aria-invalid={invalid || undefined}
                autoCapitalize="none"
                autoCorrect="off"
                id="connection-session-expires-at"
                name={field.name}
                placeholder="ISO 8601 timestamp"
                spellCheck={false}
                value={field.state.value}
                onChange={(event) => field.handleChange(event.currentTarget.value)}
              />
              <FieldDescription id="connection-session-expires-at-description">
                ISO 8601; caps presigned URL expiry at the session lifetime.
              </FieldDescription>
              <ConnectionFieldError errors={field.state.meta.errors} id={errorId} />
            </Field>
          );
        }}
      </form.Field>
    </FieldGroup>
  );
}

function describedBy(descriptionId: string, invalid: boolean, errorId: string): string {
  return invalid ? `${descriptionId} ${errorId}` : descriptionId;
}
