import { homedir } from "node:os";
import { basename, isAbsolute, join } from "node:path";
import { readFile } from "node:fs/promises";
import type { ImportCandidate, SecretPayload } from "../../shared/types.js";
import { loadAwsImportMaterial, parseAwsCandidates } from "./awsImportSource.js";
import { loadRcloneImportMaterial, parseRcloneCandidates } from "./rcloneImportSource.js";

export { parseIni, type ParsedSection } from "./importIni.js";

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
    return loadAwsImportMaterial(candidate, configText, credentialsText) ?? { candidate };
  }
  const rclonePath = join(home, ".config", "rclone", "rclone.conf");
  const rcloneText = await readImportSourceFile(rclonePath);
  if (rcloneText === undefined) {
    return { candidate };
  }
  return loadRcloneImportMaterial(candidate, rcloneText) ?? { candidate };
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
