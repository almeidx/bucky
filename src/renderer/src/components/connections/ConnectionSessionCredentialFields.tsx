import type { ReactElement } from "react";
import { Input } from "../ui/input.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionSessionCredentialFieldsProps {
  form: ConnectionFormApi;
}

export function ConnectionSessionCredentialFields({
  form,
}: ConnectionSessionCredentialFieldsProps): ReactElement {
  return (
    <div className="connection-field-grid compact">
      <form.Field name="sessionToken">
        {(field) => (
          <label className="connection-field" htmlFor="connection-session-token">
            <span>Session token</span>
            <Input
              aria-label="Session token"
              id="connection-session-token"
              name={field.name}
              placeholder="Session token"
              type="password"
              value={field.state.value}
              onChange={(event) => field.handleChange(event.currentTarget.value)}
            />
          </label>
        )}
      </form.Field>
      <form.Field name="sessionExpiresAt">
        {(field) => (
          <label className="connection-field" htmlFor="connection-session-expires-at">
            <span>Session expires at</span>
            <Input
              aria-label="Session expires at"
              id="connection-session-expires-at"
              name={field.name}
              placeholder="ISO 8601 timestamp"
              value={field.state.value}
              onChange={(event) => field.handleChange(event.currentTarget.value)}
            />
          </label>
        )}
      </form.Field>
    </div>
  );
}
