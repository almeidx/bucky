import type { ReactElement } from "react";
import { ShieldAlert } from "lucide-react";
import { FieldLegend, FieldSet } from "../ui/field.js";
import { ConnectionCustomCaBundleField } from "./ConnectionCustomCaBundleField.js";
import { ConnectionSecurityCheckFields } from "./ConnectionSecurityCheckFields.js";
import { ConnectionSecurityWarnings } from "./ConnectionSecurityWarnings.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionSecuritySectionProps {
  form: ConnectionFormApi;
  requiresHttpWarning: boolean;
  acceptedHttpWarning: boolean;
  skipTlsVerify: boolean;
}

export function ConnectionSecuritySection({
  form,
  requiresHttpWarning,
  acceptedHttpWarning,
  skipTlsVerify,
}: ConnectionSecuritySectionProps): ReactElement {
  return (
    <FieldSet className="connection-section">
      <FieldLegend>
        <ShieldAlert aria-hidden="true" />
        <h3>Security</h3>
      </FieldLegend>
      <ConnectionCustomCaBundleField form={form} />
      <ConnectionSecurityCheckFields form={form} requiresHttpWarning={requiresHttpWarning} />
      <ConnectionSecurityWarnings
        acceptedHttpWarning={acceptedHttpWarning}
        requiresHttpWarning={requiresHttpWarning}
        skipTlsVerify={skipTlsVerify}
      />
    </FieldSet>
  );
}
