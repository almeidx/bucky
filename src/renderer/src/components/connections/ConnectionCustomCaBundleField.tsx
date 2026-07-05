import type { ReactElement } from "react";
import { Input } from "../ui/input.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionCustomCaBundleFieldProps {
  form: ConnectionFormApi;
}

export function ConnectionCustomCaBundleField({
  form,
}: ConnectionCustomCaBundleFieldProps): ReactElement {
  return (
    <div className="connection-field-grid">
      <form.Field name="customCaBundlePath">
        {(field) => (
          <label className="connection-field span-2" htmlFor="connection-custom-ca-bundle-path">
            <span>Custom CA bundle path</span>
            <Input
              aria-label="Custom CA bundle path"
              id="connection-custom-ca-bundle-path"
              name={field.name}
              placeholder="/etc/ssl/object-store-ca.pem"
              value={field.state.value}
              onChange={(event) => field.handleChange(event.currentTarget.value)}
            />
          </label>
        )}
      </form.Field>
    </div>
  );
}
