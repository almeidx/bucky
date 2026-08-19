import { describe, expect, it } from "vitest";
import type { ImportCandidate } from "../../../../shared/types.js";
import {
  connectionImportScanFailedDialogState,
  connectionImportScanStartedDialogState,
  connectionImportScanSucceededDialogState,
} from "./connectionImportDiscoveryDialogState.js";
import {
  connectionImportSubmitFailedDialogState,
  connectionImportSubmittingDialogState,
} from "./connectionImportSubmitDialogState.js";
import {
  connectionImportPlaintextWarningDialogState,
  connectionImportWarningDialogState,
  requiresImportHttpWarning,
} from "./connectionImportWarningDialogState.js";
import {
  awsProdCandidate,
  candidate,
  connectionDialog,
  httpCandidate,
} from "./connectionImportStateTestHelpers.js";

describe("connectionImportState discovery dialogs", () => {
  it("opens a loading import dialog from a closed dialog", () => {
    expect(connectionImportScanStartedDialogState({ kind: "none" })).toEqual({
      kind: "connection",
      importLoading: true,
      importMode: true,
    });
  });

  it.each([
    {
      name: "discovery success",
      actual: (): unknown =>
        connectionImportScanSucceededDialogState({ kind: "none" }, [awsProdCandidate]),
    },
    {
      name: "discovery failure",
      actual: (): unknown => connectionImportScanFailedDialogState({ kind: "none" }, "failed"),
    },
  ])("leaves a closed dialog closed on $name", ({ actual }) => {
    expect(actual()).toEqual({ kind: "none" });
  });
});

describe("connectionImportState submit dialogs", () => {
  it.each([
    {
      name: "submission start",
      actual: (): unknown => connectionImportSubmittingDialogState({ kind: "none" }, "aws:prod"),
    },
    {
      name: "submission failure",
      actual: (): unknown =>
        connectionImportSubmitFailedDialogState({ kind: "none" }, "Import failed."),
    },
  ])("leaves a closed dialog closed on $name", ({ actual }) => {
    expect(actual()).toEqual({ kind: "none" });
  });

  it("marks the pending candidate and clears the previous error when submission starts", () => {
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

describe("connectionImportState HTTP warnings", () => {
  it.each<{ name: string; candidate: ImportCandidate; expected: boolean }>([
    {
      name: "secret-bearing HTTP endpoints require a warning",
      candidate: httpCandidate,
      expected: true,
    },
    {
      name: "HTTP endpoints without a secret do not",
      candidate: candidate({ endpoint: "http://127.0.0.1:9000", hasSecret: false }),
      expected: false,
    },
    {
      name: "an explicit opt-out suppresses the warning",
      candidate: candidate({ endpoint: "http://127.0.0.1:9000", requiresHttpWarning: false }),
      expected: false,
    },
    {
      name: "candidates without an endpoint do not",
      candidate: candidate({ endpoint: undefined, hasSecret: true }),
      expected: false,
    },
    {
      name: "an explicit opt-in warns even for HTTPS endpoints",
      candidate: candidate({ endpoint: "https://s3.amazonaws.com", requiresHttpWarning: true }),
      expected: true,
    },
  ])("$name", ({ candidate: importCandidate, expected }) => {
    expect(requiresImportHttpWarning(importCandidate)).toBe(expected);
  });

  it("keeps discovery loading while replacing the previous error with the warning", () => {
    expect(
      connectionImportWarningDialogState(
        connectionDialog({
          importCandidates: [awsProdCandidate],
          importError: "Import failed.",
          importLoading: true,
        }),
        httpCandidate,
      ),
    ).toEqual({
      kind: "connection",
      importCandidates: [awsProdCandidate],
      importError: undefined,
      importHttpWarningCandidate: httpCandidate,
      importLoading: true,
      importMode: true,
      importPlaintextCandidate: undefined,
    });
  });
});
