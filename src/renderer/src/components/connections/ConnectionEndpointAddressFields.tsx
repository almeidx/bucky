import type { ReactElement } from "react";
import { ConnectionAddressingField } from "./ConnectionAddressingField.js";
import { ConnectionEndpointUrlField } from "./ConnectionEndpointUrlField.js";
import { ConnectionRegionField } from "./ConnectionRegionField.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionEndpointAddressFieldsProps {
  form: ConnectionFormApi;
  markAddressingEdited(): void;
  markEndpointEdited(): void;
  markRegionEdited(): void;
}

export function ConnectionEndpointAddressFields({
  form,
  markAddressingEdited,
  markEndpointEdited,
  markRegionEdited,
}: ConnectionEndpointAddressFieldsProps): ReactElement {
  return (
    <>
      <ConnectionEndpointUrlField form={form} markEndpointEdited={markEndpointEdited} />
      <ConnectionRegionField form={form} markRegionEdited={markRegionEdited} />
      <ConnectionAddressingField form={form} markAddressingEdited={markAddressingEdited} />
    </>
  );
}
