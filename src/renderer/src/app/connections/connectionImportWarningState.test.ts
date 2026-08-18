import { describe, expect, it } from "vitest";
import {
  connectionImportWarningDialogState,
  requiresImportHttpWarning,
} from "./connectionImportState.js";
import {
  awsProdCandidate,
  candidate,
  connectionDialog,
  httpCandidate,
} from "./connectionImportStateTestHelpers.js";

describe("connectionImportState HTTP warnings", () => {
  it("derives HTTP import warning requirements", () => {
    expect(requiresImportHttpWarning(httpCandidate)).toBe(true);
    expect(
      requiresImportHttpWarning(
        candidate({
          endpoint: "http://127.0.0.1:9000",
          hasSecret: false,
        }),
      ),
    ).toBe(false);
    expect(
      requiresImportHttpWarning(
        candidate({
          endpoint: "http://127.0.0.1:9000",
          requiresHttpWarning: false,
        }),
      ),
    ).toBe(false);
    expect(
      requiresImportHttpWarning(
        candidate({
          endpoint: undefined,
          hasSecret: true,
        }),
      ),
    ).toBe(false);
    expect(
      requiresImportHttpWarning(
        candidate({
          endpoint: "https://s3.amazonaws.com",
          requiresHttpWarning: true,
        }),
      ),
    ).toBe(true);
  });

  it("opens or updates HTTP warning dialog state", () => {
    expect(connectionImportWarningDialogState({ kind: "none" }, httpCandidate)).toEqual({
      kind: "connection",
      importHttpWarningCandidate: httpCandidate,
      importMode: true,
    });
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
