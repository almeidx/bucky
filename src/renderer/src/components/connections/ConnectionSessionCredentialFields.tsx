import type { ReactElement } from "react";
import { Field, FieldGroup, FieldLabel } from "../ui/field.js";
import { Input } from "../ui/input.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionSessionCredentialFieldsProps {
  form: ConnectionFormApi;
}

export function ConnectionSessionCredentialFields({
  form,
}: ConnectionSessionCredentialFieldsProps): ReactElement {
  return (
    <FieldGroup className="connection-field-grid compact">
      <form.Field name="sessionToken">
        {(field) => (
          <Field className="connection-field">
            <FieldLabel htmlFor="connection-session-token">Session token</FieldLabel>
            <Input
              aria-label="Session token"
              id="connection-session-token"
              name={field.name}
              placeholder="Session token"
              type="password"
              value={field.state.value}
              onChange={(event) => field.handleChange(event.currentTarget.value)}
            />
          </Field>
        )}
      </form.Field>
      <form.Field name="sessionExpiresAt">
        {(field) => (
          <Field className="connection-field">
            <FieldLabel htmlFor="connection-session-expires-at">Session expires at</FieldLabel>
            <Input
              aria-label="Session expires at"
              id="connection-session-expires-at"
              name={field.name}
              placeholder="ISO 8601 timestamp"
              value={field.state.value}
              onChange={(event) => field.handleChange(event.currentTarget.value)}
            />
          </Field>
        )}
      </form.Field>
    </FieldGroup>
  );
}
