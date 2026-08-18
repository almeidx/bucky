import { ReactElement } from "react";
import { ShieldAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "../ui/alert.js";
import { FieldDescription, FieldLegend, FieldSet } from "../ui/field.js";
import { ConnectionCredentialPairFields } from "./ConnectionCredentialPairFields.js";
import { ConnectionSessionCredentialFields } from "./ConnectionSessionCredentialFields.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionCredentialsSectionProps {
  editingConnection?: boolean;
  form: ConnectionFormApi;
  missingCredentialPair: boolean;
  replacingCredentials?: boolean;
  requiresCredentialPair: boolean;
}

export function ConnectionCredentialsSection({
  editingConnection = false,
  form,
  missingCredentialPair,
  replacingCredentials = false,
  requiresCredentialPair,
}: ConnectionCredentialsSectionProps): ReactElement {
  return (
    <FieldSet aria-describedby="connection-credentials-description">
      <FieldLegend>Credentials</FieldLegend>
      <FieldDescription id="connection-credentials-description">
        {editingConnection
          ? replacingCredentials
            ? "Saving replaces the stored key pair; blank session fields clear stored session values."
            : "Leave all credential fields blank to keep the stored set; enter both keys to replace it."
          : "Session credentials are optional."}
      </FieldDescription>
      <ConnectionCredentialPairFields form={form} requiresCredentialPair={requiresCredentialPair} />
      {missingCredentialPair && (
        <Alert>
          <ShieldAlert data-icon="inline-start" />
          <AlertTitle>Both keys are required</AlertTitle>
          <AlertDescription>
            Enter both access key ID and secret access key to replace stored credentials.
          </AlertDescription>
        </Alert>
      )}
      <ConnectionSessionCredentialFields form={form} />
    </FieldSet>
  );
}
