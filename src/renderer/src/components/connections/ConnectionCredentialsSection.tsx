import { ReactElement } from "react";
import { ShieldAlert } from "lucide-react";
import { Alert, AlertDescription } from "../ui/alert.js";
import { FieldDescription, FieldLegend, FieldSet } from "../ui/field.js";
import { ConnectionCredentialPairFields } from "./ConnectionCredentialPairFields.js";
import { ConnectionSessionCredentialFields } from "./ConnectionSessionCredentialFields.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionCredentialsSectionProps {
  form: ConnectionFormApi;
  missingCredentialPair: boolean;
  requiresCredentialPair: boolean;
}

export function ConnectionCredentialsSection({
  form,
  missingCredentialPair,
  requiresCredentialPair,
}: ConnectionCredentialsSectionProps): ReactElement {
  return (
    <FieldSet aria-describedby="connection-credentials-description">
      <FieldLegend>Credentials</FieldLegend>
      <FieldDescription id="connection-credentials-description">
        {requiresCredentialPair
          ? "Enter the access-key pair used for requests. Temporary session credentials are optional."
          : "Leave the access key ID and secret access key blank to keep the stored credentials. Enter both to replace them."}
      </FieldDescription>
      <ConnectionCredentialPairFields form={form} requiresCredentialPair={requiresCredentialPair} />
      {missingCredentialPair && (
        <Alert>
          <ShieldAlert data-icon="inline-start" />
          <AlertDescription>
            Enter both access key ID and secret access key to replace stored credentials.
          </AlertDescription>
        </Alert>
      )}
      <ConnectionSessionCredentialFields form={form} />
    </FieldSet>
  );
}
