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
    candidateRows: buildConnectionImportCandidateRows(importCandidates, importingCandidateId),
    emptyMessage:
      importCandidates && !importLoading && importCandidates.length === 0
        ? "No importable connections found."
        : undefined,
    errorMessage: importError,
    httpWarning: buildConnectionImportHttpWarningModel(
      importHttpWarningCandidate,
      importingCandidateId,
    ),
    scanButton: buildConnectionImportScanButtonModel(importAvailable, importLoading),
    unavailableWarning: importAvailable ? undefined : importUnavailableMessage,
  };
}
