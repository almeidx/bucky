import type { ConnectionImportCandidateRowModel } from "./connectionImportCandidateRowModel.js";
import { buildConnectionImportCandidateRows } from "./connectionImportCandidateRowModel.js";
import type { ConnectionImportHttpWarningModel } from "./connectionImportHttpWarningModel.js";
import { buildConnectionImportHttpWarningModel } from "./connectionImportHttpWarningModel.js";
import type { ConnectionImportScanButtonModel } from "./connectionImportScanButtonModel.js";
import { buildConnectionImportScanButtonModel } from "./connectionImportScanButtonModel.js";
import type { ConnectionImportSectionModelOptions } from "./connectionImportSectionModelTypes.js";

export type {
  ConnectionImportCandidateRowModel,
  ConnectionImportHttpWarningModel,
  ConnectionImportScanButtonModel,
  ConnectionImportSectionModelOptions,
};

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
