import type { ReactElement } from "react";
import { Field, FieldDescription, FieldLabel } from "../ui/field.js";
import { Input } from "../ui/input.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

const CUSTOM_CA_DESCRIPTION_ID = "connection-custom-ca-bundle-path-description";

interface ConnectionCustomCaBundleFieldProps {
  form: ConnectionFormApi;
}

export function ConnectionCustomCaBundleField({
  form,
}: ConnectionCustomCaBundleFieldProps): ReactElement {
  return (
    <form.Field name="customCaBundlePath">
      {(field) => (
        <Field>
          <FieldLabel htmlFor="connection-custom-ca-bundle-path">Custom CA bundle path</FieldLabel>
          <Input
            aria-describedby={CUSTOM_CA_DESCRIPTION_ID}
            aria-label="Custom CA bundle path"
            id="connection-custom-ca-bundle-path"
            name={field.name}
            placeholder="/etc/ssl/object-store-ca.pem"
            value={field.state.value}
            onChange={(event) => field.handleChange(event.currentTarget.value)}
          />
          <FieldDescription id={CUSTOM_CA_DESCRIPTION_ID}>
            PEM bundle for this HTTPS endpoint; blank uses the system trust store.
          </FieldDescription>
        </Field>
      )}
    </form.Field>
  );
}
