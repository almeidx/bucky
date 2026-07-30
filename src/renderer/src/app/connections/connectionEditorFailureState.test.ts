import { describe, expect, it } from "vitest";
import { PLAINTEXT_CONSENT_REQUIRED_ERROR } from "../../../../shared/constants.js";
import type { NormalizedError, ValidationResult } from "../../../../shared/types.js";
import {
  connectionSaveFailedStatus,
  connectionSnapshotRefreshFailedStatus,
  connectionTestFailedStatus,
  connectionTestFailureState,
  isPlaintextConsentRequiredError,
} from "./connectionEditorState.js";

const validation: ValidationResult = {
  ok: true,
  checkedAt: "2026-06-21T12:00:00.000Z",
  message: "Connected.",
};

describe("connection editor failure state", () => {
  it("normalizes provider connection test failures and status text", () => {
    const normalized: NormalizedError = {
      category: "tls",
      title: "TLS error",
      message: " Certificate rejected. ",
      hint: "Check the certificate.",
    };

    expect(connectionTestFailureState(normalized, "2026-06-21T12:30:00.000Z")).toEqual({
      message: "Certificate rejected.",
      status: "Connection test failed: Certificate rejected.",
      validation: {
        ok: false,
        checkedAt: "2026-06-21T12:30:00.000Z",
        message: "Certificate rejected.",
        error: normalized,
      },
    });
    expect(connectionTestFailedStatus("Certificate rejected.")).toBe(
      "Connection test failed: Certificate rejected.",
    );
    expect(connectionSnapshotRefreshFailedStatus(new Error("Snapshot unavailable."))).toBe(
      "Connection snapshot refresh failed: Snapshot unavailable.",
    );
    expect(connectionSaveFailedStatus(new Error("Keyring locked."))).toBe(
      "Connection save failed: Keyring locked.",
    );
    expect(
      isPlaintextConsentRequiredError(
        new Error(`Error invoking remote method: ${PLAINTEXT_CONSENT_REQUIRED_ERROR}`),
      ),
    ).toBe(true);
    expect(isPlaintextConsentRequiredError(new Error("keyring issue"))).toBe(false);
  });

  it("formats plain and blank-normalized connection test failures", () => {
    expect(connectionTestFailureState(new Error("Network down."), validation.checkedAt)).toEqual({
      message: "Network down.",
      status: "Connection test failed: Network down.",
      validation: {
        ok: false,
        checkedAt: validation.checkedAt,
        message: "Network down.",
      },
    });

    const blankNormalized: NormalizedError = {
      category: "network",
      title: "Network error",
      message: " ",
      hint: "Check the endpoint.",
    };
    expect(connectionTestFailureState(blankNormalized, validation.checkedAt)).toEqual({
      message: "Action failed.",
      status: "Connection test failed: Action failed.",
      validation: {
        ok: false,
        checkedAt: validation.checkedAt,
        message: "Action failed.",
        error: blankNormalized,
      },
    });
  });
});
