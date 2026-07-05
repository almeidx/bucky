import { ReactElement } from "react";
import { Monitor } from "lucide-react";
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
    <section className="connection-section">
      <h3>
        <Monitor />
        Endpoint
      </h3>
      <div className="connection-field-grid">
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
      </div>
    </section>
  );
}
