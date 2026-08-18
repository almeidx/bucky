import type { ImportCandidate } from "../../../../shared/types.js";
import { providerDisplayName } from "./connectionHelpers.js";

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

export function buildConnectionImportCandidateRows(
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
