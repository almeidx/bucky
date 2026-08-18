import { ReactElement } from "react";
import { FieldDescription, FieldGroup, FieldLegend, FieldSet } from "../ui/field.js";
import { ConnectionEndpointAddressFields } from "./ConnectionEndpointAddressFields.js";
import { ConnectionEndpointIdentityFields } from "./ConnectionEndpointIdentityFields.js";
import type { ProviderTemplateFieldUpdates } from "./connectionFormInitialState.js";
import type { ConnectionFormValues } from "./connectionFormTypes.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionEndpointSectionProps {
  form: ConnectionFormApi;
  isCreatingConnection: boolean;
  applyProviderTemplate(provider: ConnectionFormValues["provider"]): ProviderTemplateFieldUpdates;
  markAddressingEdited(): void;
  markEndpointEdited(): void;
  markRegionEdited(): void;
}

export function ConnectionEndpointSection({
  form,
  isCreatingConnection,
  applyProviderTemplate,
  markAddressingEdited,
  markEndpointEdited,
  markRegionEdited,
}: ConnectionEndpointSectionProps): ReactElement {
  return (
    <FieldSet aria-describedby="connection-endpoint-description">
      <FieldLegend>Endpoint</FieldLegend>
      <FieldDescription id="connection-endpoint-description">
        Choose the provider and network address for this connection.
      </FieldDescription>
      <FieldGroup className="grid grid-cols-1 gap-4 @xl/field-group:grid-cols-2">
        <ConnectionEndpointIdentityFields
          form={form}
          isCreatingConnection={isCreatingConnection}
          applyProviderTemplate={applyProviderTemplate}
        />
        <ConnectionEndpointAddressFields
          form={form}
          markAddressingEdited={markAddressingEdited}
          markEndpointEdited={markEndpointEdited}
          markRegionEdited={markRegionEdited}
        />
      </FieldGroup>
    </FieldSet>
  );
}
