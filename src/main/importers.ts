import { homedir } from "node:os";
import { basename, isAbsolute, join } from "node:path";
import { readFile } from "node:fs/promises";
import { maskAccessKey } from "../shared/model.js";
import { inferProviderTemplateId } from "../shared/providers.js";
import type { AddressingMode, ImportCandidate, SecretPayload } from "../shared/types.js";

interface ParsedSection {
  name: string;
  values: Record<string, string>;
}

export interface ImportDiscovery {
  awsReadable: boolean;
  rcloneReadable: boolean;
  candidates: ImportCandidate[];
}

export interface ImportMaterial {
  candidate: ImportCandidate;
  secret?: SecretPayload;
}

export async function discoverImportCandidates(): Promise<ImportDiscovery> {
  const home = homeRoot();
  if (!home) {
    return {
      awsReadable: false,
      rcloneReadable: false,
      candidates: [],
    };
  }
  const awsConfig = join(home, ".aws", "config");
  const awsCredentials = join(home, ".aws", "credentials");
  const rcloneConfig = join(home, ".config", "rclone", "rclone.conf");
  const [awsConfigText, awsCredentialsText, rcloneText] = await Promise.all([
    readImportSourceFile(awsConfig),
    readImportSourceFile(awsCredentials),
    readImportSourceFile(rcloneConfig),
  ]);
  const candidates: ImportCandidate[] = [];
  if (awsConfigText !== undefined || awsCredentialsText !== undefined) {
    candidates.push(...parseAwsCandidates(awsConfigText, awsCredentialsText));
  }
  if (rcloneText !== undefined) {
    candidates.push(...parseRcloneCandidates(rcloneText));
  }
  return {
    awsReadable: awsConfigText !== undefined || awsCredentialsText !== undefined,
    rcloneReadable: rcloneText !== undefined,
    candidates,
  };
}

export async function loadImportMaterial(candidateId: string): Promise<ImportMaterial | undefined> {
  const discovery = await discoverImportCandidates();
  return loadImportMaterialFromDiscovery(discovery, candidateId);
}

export async function loadImportMaterialFromDiscovery(
  discovery: ImportDiscovery,
  candidateId: string,
): Promise<ImportMaterial | undefined> {
  const candidate = discovery.candidates.find((item) => item.id === candidateId);
  if (!candidate) {
    return undefined;
  }
  const home = homeRoot();
  if (!home) {
    return { candidate };
  }
  if (candidate.source === "aws") {
    const configPath = join(home, ".aws", "config");
    const credentialsPath = join(home, ".aws", "credentials");
    const [configText, credentialsText] = await Promise.all([
      readImportSourceFile(configPath),
      readImportSourceFile(credentialsPath),
    ]);
    if (configText === undefined && credentialsText === undefined) {
      return { candidate };
    }
    const configSections = configText === undefined ? [] : parseIni(configText);
    const credentialSections = credentialsText === undefined ? [] : parseIni(credentialsText);
    const config = configSections.find((item) => `aws:${item.name}` === candidate.id)?.values ?? {};
    const credentials =
      credentialSections.find((item) => `aws:${item.name}` === candidate.id)?.values ?? {};
    if (Object.keys(config).length === 0 && Object.keys(credentials).length === 0) {
      return { candidate };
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
  const rclonePath = join(home, ".config", "rclone", "rclone.conf");
  const rcloneText = await readImportSourceFile(rclonePath);
  if (rcloneText === undefined) {
    return { candidate };
  }
  const sections = parseIni(rcloneText);
  const section = sections.find((item) => `rclone:${item.name}` === candidate.id);
  if (!section) {
    return { candidate };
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

function parseAwsCandidates(configText?: string, credentialsText?: string): ImportCandidate[] {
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

function parseRcloneCandidates(configText: string): ImportCandidate[] {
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

function requiresHttpWarning(endpoint: string | undefined, hasSecret: boolean): boolean {
  return Boolean(endpoint?.trim().toLowerCase().startsWith("http://") && hasSecret);
}

function parseAddressing(value?: string): AddressingMode | undefined {
  if (!value) {
    return undefined;
  }
  return value === "path" || value === "path_style" ? "path" : "virtual";
}

export function parseIni(input: string): ParsedSection[] {
  const sections: ParsedSection[] = [];
  let current: ParsedSection | undefined;
  for (const rawLine of input.split(/\r?\n/u)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || line.startsWith(";")) {
      continue;
    }
    const sectionMatch = /^\[(.+)\]$/u.exec(line);
    if (sectionMatch) {
      const rawName = sectionMatch[1]!.trim();
      const name = (
        rawName.startsWith("profile ") ? rawName.slice("profile ".length) : rawName
      ).trim();
      if (!name) {
        current = undefined;
        continue;
      }
      current = { name, values: {} };
      sections.push(current);
      continue;
    }
    const delimiter = line.indexOf("=");
    if (delimiter === -1 || !current) {
      continue;
    }
    current.values[line.slice(0, delimiter).trim()] = line.slice(delimiter + 1).trim();
  }
  return sections;
}

async function readImportSourceFile(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, "utf8");
  } catch {
    return undefined;
  }
}

function homeRoot(): string | undefined {
  const home = homedir();
  return home && isAbsolute(home) ? home : undefined;
}

export function sourceFileLabel(path: string): string {
  return basename(path);
}
