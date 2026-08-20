import type { ImportCandidate } from "../../../../shared/types.js";
import { providerDisplayName, redactedEndpointPreview } from "./connectionHelpers.js";

export interface ConnectionImportSectionModelOptions {
  importAvailable: boolean;
  importCandidates?: readonly ImportCandidate[];
  importError?: string;
  importHttpWarningCandidate?: ImportCandidate;
  importLoading: boolean;
  importUnavailableMessage: string;
  importingCandidateId?: string;
}

export interface ConnectionImportCandidateRowModel {
  ariaLabel: string;
  available: boolean;
  credentialLabel: string;
  id: string;
  providerLabel: string;
  sourceLabel: string;
  title: string;
  unavailableReason?: string;
}

export interface ConnectionImportHttpWarningModel {
  endpointPreview: string;
  message: string;
}

export interface ConnectionImportScanButtonModel {
  ariaLabel: string;
  disabled: boolean;
  label: string;
  loading: boolean;
}

export interface ConnectionImportSectionModel {
  candidateRows: ConnectionImportCandidateRowModel[];
  emptyMessage?: string;
  errorMessage?: string;
  httpWarning?: ConnectionImportHttpWarningModel;
  scanButton: ConnectionImportScanButtonModel;
  statusMessage?: string;
  unavailableWarning?: string;
}

export function buildConnectionImportSectionModel({
  importAvailable,
  importCandidates,
  importError,
  importHttpWarningCandidate,
  importLoading,
  importUnavailableMessage,
  importingCandidateId,
}: ConnectionImportSectionModelOptions): ConnectionImportSectionModel {
  return {
    candidateRows: buildConnectionImportCandidateRows(importCandidates),
    emptyMessage:
      importCandidates && !importError && !importLoading && importCandidates.length === 0
        ? "No importable profiles found"
        : undefined,
    errorMessage: importError,
    httpWarning: buildConnectionImportHttpWarningModel(importHttpWarningCandidate),
    scanButton: buildConnectionImportScanButtonModel(
      importAvailable,
      importLoading,
      importCandidates !== undefined,
      Boolean(importError?.startsWith("Import discovery failed:")),
      importingCandidateId !== undefined,
    ),
    statusMessage:
      importCandidates && !importError && importCandidates.length > 0
        ? `${importCandidates.length} ${importCandidates.length === 1 ? "profile" : "profiles"} found.`
        : importLoading
          ? "Scanning readable profile files…"
          : undefined,
    unavailableWarning: importAvailable ? undefined : importUnavailableMessage,
  };
}

function buildConnectionImportCandidateRows(
  candidates: readonly ImportCandidate[] | undefined,
): ConnectionImportCandidateRowModel[] {
  return candidates?.map(connectionImportCandidateRowModel) ?? [];
}

function connectionImportCandidateRowModel(
  candidate: ImportCandidate,
): ConnectionImportCandidateRowModel {
  const sourceLabel = candidate.source === "aws" ? "AWS CLI" : "rclone";
  const providerLabel = providerDisplayName(
    candidate.provider ?? (candidate.source === "aws" ? "aws-s3" : "custom"),
  );
  const unavailableReason =
    candidate.unavailableReason ??
    (candidate.hasSecret ? undefined : "Secret credentials were not found in this profile.");

  return {
    ariaLabel: `Select ${candidate.displayName} from ${sourceLabel}, ${providerLabel}`,
    available: unavailableReason === undefined,
    credentialLabel: candidate.maskedAccessKeyId
      ? `Access key ${candidate.maskedAccessKeyId}`
      : "Access key not found",
    id: candidate.id,
    providerLabel,
    sourceLabel,
    title: candidate.displayName,
    unavailableReason,
  };
}

function buildConnectionImportHttpWarningModel(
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

function buildConnectionImportScanButtonModel(
  importAvailable: boolean,
  importLoading: boolean,
  hasScanned: boolean,
  scanFailed: boolean,
  importPending: boolean,
): ConnectionImportScanButtonModel {
  if (!importAvailable) {
    return {
      ariaLabel: "Import connections",
      disabled: true,
      label: "Import unavailable",
      loading: false,
    };
  }
  if (importLoading) {
    return {
      ariaLabel: "Scanning profiles",
      disabled: true,
      label: "Scanning",
      loading: true,
    };
  }
  const label = scanFailed ? "Retry scan" : hasScanned ? "Scan again" : "Find profiles";
  return {
    ariaLabel: label,
    disabled: importPending,
    label,
    loading: false,
  };
}
