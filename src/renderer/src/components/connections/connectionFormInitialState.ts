import { getProviderTemplate } from "../../../../shared/providerTemplates.js";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import type { ConnectionFormValues } from "./connectionFormTypes.js";

export interface ConnectionFormEditedFields {
  addressing: boolean;
  endpoint: boolean;
  region: boolean;
}

export type ProviderTemplateFieldUpdates = Partial<
  Pick<ConnectionFormValues, "addressing" | "endpoint" | "region">
>;

export function connectionFormDefaultValues(connection?: ConnectionMetadata): ConnectionFormValues {
  const initialProvider = connection?.provider ?? "custom";
  const initialTemplate = getProviderTemplate(initialProvider);

  return {
    displayName: connection?.displayName ?? "",
    provider: initialProvider,
    endpoint: connection?.endpoint ?? "",
    region: connection?.region ?? initialTemplate.regionHint,
    addressing: connection?.addressing ?? initialTemplate.addressingHint,
    accessKeyId: "",
    secretAccessKey: "",
    sessionToken: "",
    sessionExpiresAt: "",
    customCaBundlePath: connection?.customCaBundlePath ?? "",
    skipTlsVerify: Boolean(connection?.skipTlsVerify),
    acceptedHttpWarning: Boolean(connection?.acceptedHttpWarning),
    acceptedTlsWarning: Boolean(connection?.acceptedTlsWarning),
    acceptPlaintextStorage: false,
    pinnedBuckets: connection?.pinnedBuckets.join("\n") ?? "",
  };
}

export function initialConnectionFormEditedFields(
  connection?: ConnectionMetadata,
): ConnectionFormEditedFields {
  const edited = Boolean(connection);
  return {
    addressing: edited,
    endpoint: edited,
    region: edited,
  };
}

export function providerTemplateFieldUpdates(
  provider: ConnectionFormValues["provider"],
  editedFields: ConnectionFormEditedFields,
): ProviderTemplateFieldUpdates {
  const template = getProviderTemplate(provider);
  return {
    ...(editedFields.endpoint ? {} : { endpoint: template.endpointHint }),
    ...(editedFields.region ? {} : { region: template.regionHint }),
    ...(editedFields.addressing ? {} : { addressing: template.addressingHint }),
  };
}
