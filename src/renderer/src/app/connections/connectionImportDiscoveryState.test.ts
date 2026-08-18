import { describe, expect, it } from "vitest";
import {
  connectionImportScanFailedDialogState,
  connectionImportScanStartedDialogState,
  connectionImportScanSucceededDialogState,
} from "./connectionImportState.js";
import {
  awsProdCandidate,
  connectionDialog,
  httpCandidate,
} from "./connectionImportStateTestHelpers.js";

describe("connectionImportState discovery dialogs", () => {
  it("builds import discovery dialog states", () => {
    expect(connectionImportScanStartedDialogState({ kind: "none" })).toEqual({
      kind: "connection",
      importLoading: true,
      importMode: true,
    });
    expect(
      connectionImportScanStartedDialogState(
        connectionDialog({
          importError: "Previous failure.",
        }),
      ),
    ).toEqual({
      kind: "connection",
      importCandidates: undefined,
      importError: undefined,
      importHttpWarningCandidate: undefined,
      importLoading: true,
      importMode: true,
      importPlaintextCandidate: undefined,
      importReturnToManual: true,
      importingCandidateId: undefined,
    });
    expect(
      connectionImportScanSucceededDialogState(
        connectionDialog({
          importError: "Previous failure.",
          importHttpWarningCandidate: httpCandidate,
          importLoading: true,
        }),
        [awsProdCandidate],
      ),
    ).toEqual({
      kind: "connection",
      importCandidates: [awsProdCandidate],
      importError: undefined,
      importHttpWarningCandidate: undefined,
      importLoading: false,
      importMode: true,
      importPlaintextCandidate: undefined,
    });
    expect(
      connectionImportScanFailedDialogState(
        connectionDialog({
          importCandidates: [awsProdCandidate],
          importLoading: true,
        }),
        "Import discovery failed: Import scan failed.",
      ),
    ).toEqual({
      kind: "connection",
      importCandidates: undefined,
      importError: "Import discovery failed: Import scan failed.",
      importLoading: false,
      importMode: true,
    });
    expect(connectionImportScanSucceededDialogState({ kind: "none" }, [awsProdCandidate])).toEqual({
      kind: "none",
    });
    expect(connectionImportScanFailedDialogState({ kind: "none" }, "failed")).toEqual({
      kind: "none",
    });
  });
});
