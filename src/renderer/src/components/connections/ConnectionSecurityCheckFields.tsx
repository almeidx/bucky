import type { ReactElement } from "react";
import { Checkbox } from "../ui/checkbox.js";
import { Field, FieldGroup, FieldLabel } from "../ui/field.js";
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
    <FieldGroup className="connection-checks span-2">
      <form.Field name="skipTlsVerify">
        {(field) => (
          <Field>
            <FieldLabel className="w-full" htmlFor="connection-skip-tls-verify">
              <Checkbox
                aria-label="Skip TLS verification"
                checked={field.state.value}
                id="connection-skip-tls-verify"
                name={field.name}
                onCheckedChange={(checked) => field.handleChange(checked)}
              />
              <span>Skip TLS verification</span>
            </FieldLabel>
          </Field>
        )}
      </form.Field>
      <form.Field name="acceptedHttpWarning">
        {(field) => {
          const errorId = "connection-accept-http-warning-error";
          const invalid = connectionFieldHasError(field.state.meta.errors);
          return (
            <Field data-invalid={invalid || undefined}>
              <FieldLabel className="w-full" htmlFor="connection-accept-http-warning">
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
              </FieldLabel>
            </Field>
          );
        }}
      </form.Field>
    </FieldGroup>
  );
}
