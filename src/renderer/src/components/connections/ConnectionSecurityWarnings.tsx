import type { ReactElement } from "react";
import { ShieldAlert } from "lucide-react";
import { Alert, AlertDescription } from "../ui/alert.js";

interface ConnectionSecurityWarningsProps {
  acceptedHttpWarning: boolean;
  requiresHttpWarning: boolean;
  skipTlsVerify: boolean;
}

export function ConnectionSecurityWarnings({
  acceptedHttpWarning,
  requiresHttpWarning,
  skipTlsVerify,
}: ConnectionSecurityWarningsProps): ReactElement {
  return (
    <>
      {skipTlsVerify && (
        <Alert className="inline-warning">
          <ShieldAlert aria-hidden="true" />
          <AlertDescription>
            TLS certificate verification is disabled. Prefer a custom CA bundle whenever possible.
          </AlertDescription>
        </Alert>
      )}
      {requiresHttpWarning && !acceptedHttpWarning && (
        <Alert className="inline-warning">
          <ShieldAlert aria-hidden="true" />
          <AlertDescription>Credentials will be sent over unencrypted HTTP.</AlertDescription>
        </Alert>
      )}
    </>
  );
}
