import { maskAccessKey } from "../../shared/modelPathHelpers.js";
import { inferProviderTemplateId } from "../../shared/providerInference.js";
import type { ImportCandidate, SecretPayload } from "../../shared/types.js";
import { parseAddressing, requiresHttpWarning } from "./importCandidateHelpers.js";
import { parseIni } from "./importIni.js";

export function parseAwsCandidates(
  configText?: string,
  credentialsText?: string,
): ImportCandidate[] {
  const configSections = configText === undefined ? [] : parseIni(configText);
  const credentialSections = credentialsText === undefined ? [] : parseIni(credentialsText);
  const names = new Set([
    ...configSections.map((section) => section.name),
    ...credentialSections.map((section) => section.name),
  ]);
  const candidates: ImportCandidate[] = [];
  for (const name of names) {
    const config = configSections.find((section) => section.name === name)?.values ?? {};
    const credentials = credentialSections.find((section) => section.name === name)?.values ?? {};
    const accessKeyId = credentials.aws_access_key_id ?? config.aws_access_key_id;
    const endpoint = config.endpoint_url;
    candidates.push({
      id: `aws:${name}`,
      source: "aws",
      profileName: name,
      displayName: `AWS ${name}`,
      provider: inferProviderTemplateId({ endpoint }) ?? (endpoint ? "custom" : "aws-s3"),
      endpoint,
      region: config.region ?? credentials.region,
      addressing: parseAddressing(config.s3_addressing_style),
      maskedAccessKeyId: accessKeyId ? maskAccessKey(accessKeyId) : undefined,
      hasSecret: Boolean(credentials.aws_secret_access_key ?? config.aws_secret_access_key),
      requiresHttpWarning: requiresHttpWarning(
        config.endpoint_url,
        Boolean(credentials.aws_secret_access_key ?? config.aws_secret_access_key),
      ),
    });
  }
  return candidates;
}

export function loadAwsImportMaterial(
  candidate: ImportCandidate,
  configText?: string,
  credentialsText?: string,
): { candidate: ImportCandidate; secret?: SecretPayload } | undefined {
  const configSections = configText === undefined ? [] : parseIni(configText);
  const credentialSections = credentialsText === undefined ? [] : parseIni(credentialsText);
  const config = configSections.find((item) => `aws:${item.name}` === candidate.id)?.values ?? {};
  const credentials =
    credentialSections.find((item) => `aws:${item.name}` === candidate.id)?.values ?? {};
  if (Object.keys(config).length === 0 && Object.keys(credentials).length === 0) {
    return undefined;
  }
  return {
    candidate,
    secret: {
      accessKeyId: credentials.aws_access_key_id ?? config.aws_access_key_id ?? "",
      secretAccessKey: credentials.aws_secret_access_key ?? config.aws_secret_access_key ?? "",
      sessionToken: credentials.aws_session_token ?? config.aws_session_token,
    },
  };
}
