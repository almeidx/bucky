import type { ReactElement } from "react";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "../ui/field.js";
import { Input } from "../ui/input.js";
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
        {(field) => (
          <Field>
            <FieldLabel htmlFor="connection-session-token">Session token</FieldLabel>
            <ConnectionSensitiveInput
              aria-describedby="connection-session-token-description"
              autoComplete="off"
              id="connection-session-token"
              name={field.name}
              placeholder="Session token"
              value={field.state.value}
              visibilityLabel="session token"
              onChange={(event) => field.handleChange(event.currentTarget.value)}
            />
            <FieldDescription id="connection-session-token-description">
              Optional. Use only with temporary credentials.
            </FieldDescription>
          </Field>
        )}
      </form.Field>
      <form.Field name="sessionExpiresAt">
        {(field) => (
          <Field>
            <FieldLabel htmlFor="connection-session-expires-at">Session expires at</FieldLabel>
            <Input
              aria-describedby="connection-session-expires-at-description"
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
              Optional. Enter the session token expiration as an ISO 8601 timestamp.
            </FieldDescription>
          </Field>
        )}
      </form.Field>
    </FieldGroup>
  );
}
