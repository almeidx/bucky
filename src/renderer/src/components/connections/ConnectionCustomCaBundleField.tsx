import type { ReactElement } from "react";
import { Field, FieldGroup, FieldLabel } from "../ui/field.js";
import { Input } from "../ui/input.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionCustomCaBundleFieldProps {
  form: ConnectionFormApi;
}

export function ConnectionCustomCaBundleField({
  form,
}: ConnectionCustomCaBundleFieldProps): ReactElement {
  return (
    <FieldGroup className="connection-field-grid">
      <form.Field name="customCaBundlePath">
        {(field) => (
          <Field className="connection-field span-2">
            <FieldLabel htmlFor="connection-custom-ca-bundle-path">
              Custom CA bundle path
            </FieldLabel>
            <Input
              aria-label="Custom CA bundle path"
              id="connection-custom-ca-bundle-path"
              name={field.name}
              placeholder="/etc/ssl/object-store-ca.pem"
              value={field.state.value}
              onChange={(event) => field.handleChange(event.currentTarget.value)}
            />
          </Field>
        )}
      </form.Field>
    </FieldGroup>
  );
}
