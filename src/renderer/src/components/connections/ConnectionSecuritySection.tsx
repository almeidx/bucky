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
  requiresTlsWarning: boolean;
  acceptedTlsWarning: boolean;
  skipTlsVerify: boolean;
}

export function ConnectionSecuritySection({
  form,
  requiresHttpWarning,
  acceptedHttpWarning,
  requiresTlsWarning,
  acceptedTlsWarning,
  skipTlsVerify,
}: ConnectionSecuritySectionProps): ReactElement {
  return (
    <FieldSet>
      <FieldLegend>
        <ShieldAlert data-icon="inline-start" />
        Security
      </FieldLegend>
      <ConnectionCustomCaBundleField form={form} />
      <ConnectionSecurityCheckFields
        form={form}
        requiresHttpWarning={requiresHttpWarning}
        requiresTlsWarning={requiresTlsWarning}
      />
      <ConnectionSecurityWarnings
        acceptedHttpWarning={acceptedHttpWarning}
        acceptedTlsWarning={acceptedTlsWarning}
        requiresHttpWarning={requiresHttpWarning}
        requiresTlsWarning={requiresTlsWarning}
        skipTlsVerify={skipTlsVerify}
      />
    </FieldSet>
  );
}
