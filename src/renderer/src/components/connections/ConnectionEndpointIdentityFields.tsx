import type { ReactElement } from "react";
import { ConnectionDisplayNameField } from "./ConnectionDisplayNameField.js";
import { ConnectionProviderField } from "./ConnectionProviderField.js";
import type { ProviderTemplateFieldUpdates } from "./connectionFormInitialState.js";
import type { ConnectionFormValues } from "./connectionFormTypes.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionEndpointIdentityFieldsProps {
  form: ConnectionFormApi;
  applyProviderTemplate(provider: ConnectionFormValues["provider"]): ProviderTemplateFieldUpdates;
}

export function ConnectionEndpointIdentityFields({
  form,
  applyProviderTemplate,
}: ConnectionEndpointIdentityFieldsProps): ReactElement {
  return (
    <>
      <ConnectionDisplayNameField form={form} />
      <ConnectionProviderField form={form} applyProviderTemplate={applyProviderTemplate} />
    </>
  );
}
