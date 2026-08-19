import { type ReactElement } from "react";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "../ui/field.js";
import { Input } from "../ui/input.js";
import { ConnectionSecurityCheckFields } from "./ConnectionSecurityCheckFields.js";
import { type ConnectionFormApi } from "./useConnectionForm.js";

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
