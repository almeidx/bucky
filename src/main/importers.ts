import { homedir } from "node:os";
import { basename, join } from "node:path";
import { access, readFile } from "node:fs/promises";
import { constants as fsConstants } from "node:fs";
import { maskAccessKey } from "../shared/model.js";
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
  const awsConfig = join(homedir(), ".aws", "config");
  const awsCredentials = join(homedir(), ".aws", "credentials");
  const rcloneConfig = join(homedir(), ".config", "rclone", "rclone.conf");
  const [awsConfigReadable, awsCredentialsReadable, rcloneReadable] = await Promise.all([
    isReadable(awsConfig),
    isReadable(awsCredentials),
    isReadable(rcloneConfig),
  ]);
  const candidates: ImportCandidate[] = [];
  if (awsConfigReadable || awsCredentialsReadable) {
    candidates.push(
      ...(await parseAwsCandidates(
        awsConfigReadable ? awsConfig : undefined,
        awsCredentialsReadable ? awsCredentials : undefined,
      )),
    );
  }
  if (rcloneReadable) {
    candidates.push(...(await parseRcloneCandidates(rcloneConfig)));
  }
  return {
    awsReadable: awsConfigReadable || awsCredentialsReadable,
    rcloneReadable,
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
  if (candidate.source === "aws") {
    const configPath = join(homedir(), ".aws", "config");
    const credentialsPath = join(homedir(), ".aws", "credentials");
    const [configReadable, credentialsReadable] = await Promise.all([
      isReadable(configPath),
      isReadable(credentialsPath),
    ]);
    if (!configReadable && !credentialsReadable) {
      return { candidate };
    }
    const configSections = configReadable ? parseIni(await readFile(configPath, "utf8")) : [];
    const credentialSections = credentialsReadable
      ? parseIni(await readFile(credentialsPath, "utf8"))
      : [];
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
  const rclonePath = join(homedir(), ".config", "rclone", "rclone.conf");
  if (!(await isReadable(rclonePath))) {
    return { candidate };
  }
  const sections = parseIni(await readFile(rclonePath, "utf8"));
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

async function parseAwsCandidates(
  configPath?: string,
  credentialsPath?: string,
): Promise<ImportCandidate[]> {
  const configSections = configPath ? parseIni(await readFile(configPath, "utf8")) : [];
  const credentialSections = credentialsPath
    ? parseIni(await readFile(credentialsPath, "utf8"))
    : [];
  const names = new Set([
    ...configSections.map((section) => section.name),
    ...credentialSections.map((section) => section.name),
  ]);
  const candidates: ImportCandidate[] = [];
  for (const name of names) {
    const config = configSections.find((section) => section.name === name)?.values ?? {};
    const credentials = credentialSections.find((section) => section.name === name)?.values ?? {};
    const accessKeyId = credentials.aws_access_key_id ?? config.aws_access_key_id;
    candidates.push({
      id: `aws:${name}`,
      source: "aws",
      profileName: name,
      displayName: `AWS ${name}`,
      endpoint: config.endpoint_url,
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

async function parseRcloneCandidates(configPath: string): Promise<ImportCandidate[]> {
  const sections = parseIni(await readFile(configPath, "utf8"));
  return sections
    .filter((section) => section.values.type === "s3")
    .map((section) => {
      const endpoint = section.values.endpoint;
      const provider = section.values.provider ? `${section.values.provider} ` : "";
      return {
        id: `rclone:${section.name}`,
        source: "rclone",
        profileName: section.name,
        displayName: `${provider}${section.name}`.trim(),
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
      const rawName = sectionMatch[1]!;
      const name = rawName.startsWith("profile ") ? rawName.slice("profile ".length) : rawName;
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

async function isReadable(path: string): Promise<boolean> {
  try {
    await access(path, fsConstants.R_OK);
    return true;
  } catch {
    return false;
  }
}

export function sourceFileLabel(path: string): string {
  return basename(path);
}
