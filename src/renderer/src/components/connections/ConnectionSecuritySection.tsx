import type { ReactElement } from "react";
import { FieldDescription, FieldGroup, FieldLegend, FieldSet } from "../ui/field.js";
import { ConnectionCustomCaBundleField } from "./ConnectionCustomCaBundleField.js";
import { ConnectionSecurityCheckFields } from "./ConnectionSecurityCheckFields.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionSecuritySectionProps {
  form: ConnectionFormApi;
  acceptPlaintextStorage: boolean;
  requiresHttpWarning: boolean;
  requiresPlaintextConsent: boolean;
  acceptedHttpWarning: boolean;
  requiresTlsWarning: boolean;
  acceptedTlsWarning: boolean;
  customCaBundlePath: string;
  disabled: boolean;
  focusPlaintextConsent: boolean;
  skipTlsVerify: boolean;
  usesPlaintextStorage: boolean;
}

export function ConnectionSecuritySection({
  form,
  acceptPlaintextStorage,
  requiresHttpWarning,
  requiresPlaintextConsent,
  acceptedHttpWarning,
  requiresTlsWarning,
  acceptedTlsWarning,
  customCaBundlePath,
  disabled,
  focusPlaintextConsent,
  skipTlsVerify,
  usesPlaintextStorage,
}: ConnectionSecuritySectionProps): ReactElement {
  return (
    <FieldSet>
      <FieldLegend>Security</FieldLegend>
      <FieldDescription>
        Keep transport verification enabled whenever possible. Risky transport or credential storage
        choices require explicit acceptance before saving.
      </FieldDescription>
      <FieldGroup>
        <ConnectionCustomCaBundleField form={form} />
        <ConnectionSecurityCheckFields
          acceptPlaintextStorage={acceptPlaintextStorage}
          acceptedHttpWarning={acceptedHttpWarning}
          acceptedTlsWarning={acceptedTlsWarning}
          customCaBundlePath={customCaBundlePath}
          disabled={disabled}
          focusPlaintextConsent={focusPlaintextConsent}
          form={form}
          requiresHttpWarning={requiresHttpWarning}
          requiresTlsWarning={requiresTlsWarning}
          requiresPlaintextConsent={requiresPlaintextConsent}
          skipTlsVerify={skipTlsVerify}
          usesPlaintextStorage={usesPlaintextStorage}
        />
      </FieldGroup>
    </FieldSet>
  );
}
