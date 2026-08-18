import { describe, expect, it } from "vitest";
import {
  connectionImportPlaintextWarningDialogState,
  connectionImportSubmitFailedDialogState,
  connectionImportSubmittingDialogState,
} from "./connectionImportState.js";
import {
  awsProdCandidate,
  connectionDialog,
  httpCandidate,
} from "./connectionImportStateTestHelpers.js";

describe("connectionImportState submit dialogs", () => {
  it("starts and fails import submissions only while a connection dialog is active", () => {
    expect(connectionImportSubmittingDialogState({ kind: "none" }, "aws:prod")).toEqual({
      kind: "none",
    });
    expect(connectionImportSubmitFailedDialogState({ kind: "none" }, "Import failed.")).toEqual({
      kind: "none",
    });

    expect(
      connectionImportSubmittingDialogState(
        connectionDialog({
          importCandidates: [awsProdCandidate],
          importError: "Previous failure.",
        }),
        "aws:prod",
      ),
    ).toEqual({
      kind: "connection",
      importCandidates: [awsProdCandidate],
      importError: undefined,
      importHttpWarningCandidate: undefined,
      importMode: true,
      importPlaintextCandidate: undefined,
      importingCandidateId: "aws:prod",
    });
    expect(
      connectionImportSubmitFailedDialogState(
        connectionDialog({
          importCandidates: [awsProdCandidate],
          importingCandidateId: "aws:prod",
        }),
        "Import failed: Import write failed.",
      ),
    ).toEqual({
      kind: "connection",
      importCandidates: [awsProdCandidate],
      importError: "Import failed: Import write failed.",
      importingCandidateId: undefined,
    });
    expect(
      connectionImportSubmitFailedDialogState(
        connectionDialog({
          importCandidates: [httpCandidate],
          importHttpWarningCandidate: httpCandidate,
          importingCandidateId: "rclone:local",
        }),
        "Import failed: HTTP import failed.",
      ),
    ).toEqual({
      kind: "connection",
      importCandidates: [httpCandidate],
      importError: "Import failed: HTTP import failed.",
      importHttpWarningCandidate: httpCandidate,
      importingCandidateId: undefined,
    });
  });

  it("keeps same-candidate warnings pending and clears stale warnings for a different import", () => {
    expect(
      connectionImportSubmittingDialogState(
        connectionDialog({ importHttpWarningCandidate: httpCandidate }),
        httpCandidate.id,
      ),
    ).toEqual({
      kind: "connection",
      importError: undefined,
      importHttpWarningCandidate: httpCandidate,
      importMode: true,
      importPlaintextCandidate: undefined,
      importingCandidateId: httpCandidate.id,
    });

    expect(
      connectionImportSubmittingDialogState(
        connectionImportPlaintextWarningDialogState(
          connectionDialog({ importCandidates: [httpCandidate] }),
          httpCandidate,
        ),
        httpCandidate.id,
      ),
    ).toEqual({
      kind: "connection",
      importCandidates: [httpCandidate],
      importError: undefined,
      importHttpWarningCandidate: undefined,
      importMode: true,
      importPlaintextCandidate: httpCandidate,
      importingCandidateId: httpCandidate.id,
    });

    expect(
      connectionImportSubmittingDialogState(
        connectionDialog({
          importHttpWarningCandidate: httpCandidate,
          importPlaintextCandidate: httpCandidate,
        }),
        awsProdCandidate.id,
      ),
    ).toEqual({
      kind: "connection",
      importError: undefined,
      importHttpWarningCandidate: undefined,
      importMode: true,
      importPlaintextCandidate: undefined,
      importingCandidateId: awsProdCandidate.id,
    });
  });
});
