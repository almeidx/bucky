import { maskAccessKey } from "../../shared/modelPathHelpers.js";
import { inferProviderTemplateId } from "../../shared/providerInference.js";
import type { ImportCandidate, SecretPayload } from "../../shared/types.js";
import { parseAddressing, requiresHttpWarning } from "./importCandidateHelpers.js";
import { parseIni } from "./importIni.js";

export function parseRcloneCandidates(configText: string): ImportCandidate[] {
  const sections = parseIni(configText);
  return sections
    .filter((section) => section.values.type === "s3")
    .map((section) => {
      const endpoint = section.values.endpoint;
      const provider = section.values.provider ? `${section.values.provider} ` : "";
      const providerId = inferProviderTemplateId({ provider: section.values.provider, endpoint });
      return {
        id: `rclone:${section.name}`,
        source: "rclone",
        profileName: section.name,
        displayName: `${provider}${section.name}`.trim(),
        provider: providerId,
        endpoint,
        region: section.values.region,
        addressing: parseAddressing(
          section.values.force_path_style === "true" ? "path" : undefined,
        ),
        maskedAccessKeyId: section.values.access_key_id
          ? maskAccessKey(section.values.access_key_id)
          : undefined,
        hasSecret: Boolean(section.values.secret_access_key),
        requiresHttpWarning: requiresHttpWarning(
          endpoint,
          Boolean(section.values.secret_access_key),
        ),
      };
    });
}

export function loadRcloneImportMaterial(
  candidate: ImportCandidate,
  configText: string,
): { candidate: ImportCandidate; secret?: SecretPayload } | undefined {
  const sections = parseIni(configText);
  const section = sections.find((item) => `rclone:${item.name}` === candidate.id);
  if (!section) {
    return undefined;
  }
  return {
    candidate,
    secret: {
      accessKeyId: section.values.access_key_id ?? "",
      secretAccessKey: section.values.secret_access_key ?? "",
      sessionToken: section.values.session_token,
    },
  };
}
