import type { ImportCandidate } from "../../../../shared/types.js";
import { redactedEndpointPreview } from "./connectionHelpers.js";

export interface ConnectionImportHttpWarningModel {
  endpointPreview: string;
  message: string;
}

export function buildConnectionImportHttpWarningModel(
  candidate: ImportCandidate | undefined,
): ConnectionImportHttpWarningModel | undefined {
  if (!candidate) {
    return undefined;
  }

  return {
    endpointPreview: redactedEndpointPreview(candidate.endpoint) || "Endpoint unavailable",
    message: `${candidate.displayName} uses an unencrypted HTTP endpoint. Imported credentials may be sent without TLS when this connection is used.`,
  };
}
