import type { RendererConnectionMetadata } from "../../../../shared/types.js";
import { providerDisplayName, redactedEndpointPreview } from "../connections/connectionHelpers.js";

export function connectionRemovalIdentity(connection: RendererConnectionMetadata): string {
  return [
    providerDisplayName(connection.provider),
    redactedEndpointPreview(connection.endpoint),
    connection.region,
    connection.maskedAccessKeyId,
  ]
    .filter(Boolean)
    .join(" · ");
}
