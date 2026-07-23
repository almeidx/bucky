import { ReactElement } from "react";
import { Monitor } from "lucide-react";
import { FieldGroup, FieldLegend, FieldSet } from "../ui/field.js";
import { ConnectionEndpointAddressFields } from "./ConnectionEndpointAddressFields.js";
import { ConnectionEndpointIdentityFields } from "./ConnectionEndpointIdentityFields.js";
import type { ConnectionFormValues } from "./connectionFormTypes.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionEndpointSectionProps {
  form: ConnectionFormApi;
  applyProviderTemplate(provider: ConnectionFormValues["provider"]): void;
  markAddressingEdited(): void;
  markEndpointEdited(): void;
  markRegionEdited(): void;
}

export function ConnectionEndpointSection({
  form,
  applyProviderTemplate,
  markAddressingEdited,
  markEndpointEdited,
  markRegionEdited,
}: ConnectionEndpointSectionProps): ReactElement {
  return (
    <FieldSet>
      <FieldLegend>
        <Monitor data-icon="inline-start" />
        Endpoint
      </FieldLegend>
      <FieldGroup className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <ConnectionEndpointIdentityFields
          form={form}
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
