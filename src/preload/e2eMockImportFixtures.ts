import { PLAINTEXT_CONSENT_REQUIRED_ERROR } from "../shared/constants.js";
import type { CreateConnectionInput, ImportCandidate } from "../shared/types.js";

export function makeE2eImportCandidates(): ImportCandidate[] {
  if (process.env.BUCKY_E2E_IMPORT_PROFILES !== "1") {
    return [];
  }
  return [
    {
      id: "aws:e2e-production",
      source: "aws",
      profileName: "production",
      displayName: "Imported production",
      provider: "aws-s3",
      endpoint: "https://s3.amazonaws.com/RAW_AWS_PATH?opaque=RAW_AWS_QUERY#RAW_AWS_FRAGMENT",
      region: "us-east-1",
      addressing: "virtual",
      maskedAccessKeyId: "AKIA...PORT",
      hasSecret: true,
    },
    {
      id: "rclone:e2e-local",
      source: "rclone",
      profileName: "local",
      displayName: "Local MinIO",
      provider: "minio",
      endpoint: "http://127.0.0.1:9000/RAW_RCLONE_PATH?opaque=RAW_RCLONE_QUERY",
      region: "us-east-1",
      addressing: "path",
      maskedAccessKeyId: "MINI...PORT",
      hasSecret: true,
      requiresHttpWarning: true,
    },
    {
      id: "rclone:e2e-missing",
      source: "rclone",
      profileName: "archive",
      displayName: "Archive profile",
      provider: "cloudflare-r2",
      maskedAccessKeyId: "R2KE...PORT",
      hasSecret: false,
      unavailableReason: "The profile has no readable secret key.",
    },
  ];
}

export function makeE2eImportedConnectionInput(
  candidate: ImportCandidate,
  acceptedHttpWarning: boolean,
  acceptPlaintextStorage: boolean,
  keyringAvailable: boolean,
): CreateConnectionInput {
  if (!candidate.hasSecret || candidate.unavailableReason) {
    throw new Error("Selected import source has no readable secret material.");
  }
  if (candidate.requiresHttpWarning && !acceptedHttpWarning) {
    throw new Error("Import requires explicit acceptance for an unencrypted HTTP endpoint.");
  }
  if (!keyringAvailable && !acceptPlaintextStorage) {
    throw new Error(PLAINTEXT_CONSENT_REQUIRED_ERROR);
  }
  return {
    displayName: candidate.displayName,
    provider: candidate.provider ?? "custom",
    endpoint: candidate.endpoint ?? "https://s3.example.com",
    region: candidate.region ?? "us-east-1",
    addressing: candidate.addressing ?? "path",
    skipTlsVerify: false,
    acceptedHttpWarning,
    acceptedTlsWarning: false,
    acceptPlaintextStorage,
    pinnedBuckets: [],
    secret: {
      accessKeyId: candidate.source === "aws" ? "AKIA_E2E_IMPORTED" : "MINIO_E2E_IMPORTED",
      secretAccessKey: "RAW_E2E_SECRET",
    },
  };
}

export async function delayE2eImport(operation: "scan" | "submit"): Promise<void> {
  const variable =
    operation === "scan" ? "BUCKY_E2E_IMPORT_SCAN_DELAY_MS" : "BUCKY_E2E_IMPORT_DELAY_MS";
  const delayMs = Number.parseInt(process.env[variable] ?? "", 10);
  if (Number.isFinite(delayMs) && delayMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
}
