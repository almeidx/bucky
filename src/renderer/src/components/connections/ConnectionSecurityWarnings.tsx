import type { ReactElement } from "react";
import { ShieldAlert } from "lucide-react";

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
        <div className="inline-warning">
          <ShieldAlert />
          TLS certificate verification is disabled. Prefer a custom CA bundle whenever possible.
        </div>
      )}
      {requiresHttpWarning && !acceptedHttpWarning && (
        <div className="inline-warning">
          <ShieldAlert />
          Credentials will be sent over unencrypted HTTP.
        </div>
      )}
    </>
  );
}
