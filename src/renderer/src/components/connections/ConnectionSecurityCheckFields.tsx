import type { ReactElement } from "react";
import { Checkbox } from "../ui/checkbox.js";
import { ConnectionFieldError, connectionFieldHasError } from "./ConnectionFieldError.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionSecurityCheckFieldsProps {
  form: ConnectionFormApi;
  requiresHttpWarning: boolean;
}

export function ConnectionSecurityCheckFields({
  form,
  requiresHttpWarning,
}: ConnectionSecurityCheckFieldsProps): ReactElement {
  return (
    <div className="connection-checks span-2">
      <form.Field name="skipTlsVerify">
        {(field) => (
          <label htmlFor="connection-skip-tls-verify">
            <Checkbox
              aria-label="Skip TLS verification"
              checked={field.state.value}
              id="connection-skip-tls-verify"
              name={field.name}
              onCheckedChange={(checked) => field.handleChange(checked)}
            />
            <span>Skip TLS verification</span>
          </label>
        )}
      </form.Field>
      <form.Field name="acceptedHttpWarning">
        {(field) => {
          const errorId = "connection-accept-http-warning-error";
          const invalid = connectionFieldHasError(field.state.meta.errors);
          return (
            <label htmlFor="connection-accept-http-warning">
              <Checkbox
                aria-describedby={invalid ? errorId : undefined}
                aria-invalid={invalid || undefined}
                aria-label="Accept HTTP credential warning"
                checked={field.state.value}
                id="connection-accept-http-warning"
                name={field.name}
                required={requiresHttpWarning}
                onCheckedChange={(checked) => field.handleChange(checked)}
              />
              <span>Accept HTTP credential warning</span>
              <ConnectionFieldError errors={field.state.meta.errors} id={errorId} />
            </label>
          );
        }}
      </form.Field>
    </div>
  );
}
