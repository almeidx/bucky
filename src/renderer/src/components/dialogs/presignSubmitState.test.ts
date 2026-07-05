import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRESIGN_SECONDS,
  MAX_SIGV4_PRESIGN_SECONDS,
} from "../../../../shared/constants.js";
import type { NormalizedError } from "../../../../shared/types.js";
import {
  applyPresignSubmitFailure,
  applyPresignSubmitResult,
  closeStalePresignSubmitDialog,
  isPresignSubmitStale,
  planPresignSubmit,
  PRESIGN_SUBMIT_STALE_STATUS,
  presignSubmitFailureStatus,
} from "./presignSubmitState.js";
import {
  activeTab,
  connectionId,
  presignDialog,
  presignResult,
  source,
} from "./objectDetailSubmitStateTestHelpers.js";

describe("presignSubmitState planning", () => {
  it("ignores non-presign dialogs and detects stale presign selections", () => {
    expect(planPresignSubmit({ kind: "none" }, activeTab())).toEqual({ kind: "noop" });
    expect(isPresignSubmitStale(source, activeTab())).toBe(false);
    expect(planPresignSubmit(presignDialog(), activeTab({ prefix: "archive/" }))).toEqual({
      kind: "stale",
      source,
    });
  });

  it("builds bounded presign requests and omits empty filenames", () => {
    const dialog = presignDialog({
      expires: MAX_SIGV4_PRESIGN_SECONDS + 120,
      filename: "",
    });

    expect(planPresignSubmit(dialog, activeTab())).toEqual({
      kind: "submit",
      context: {
        source,
        key: "docs/report.json",
        expires: MAX_SIGV4_PRESIGN_SECONDS,
      },
      request: {
        connectionId,
        bucket: source.bucket,
        key: "docs/report.json",
        expiresInSeconds: MAX_SIGV4_PRESIGN_SECONDS,
        filename: undefined,
      },
    });
  });

  it("defaults malformed presign expiry values before submission", () => {
    expect(planPresignSubmit(presignDialog({ expires: Number.NaN }), activeTab())).toEqual(
      expect.objectContaining({
        kind: "submit",
        context: expect.objectContaining({ expires: DEFAULT_PRESIGN_SECONDS }),
        request: expect.objectContaining({ expiresInSeconds: DEFAULT_PRESIGN_SECONDS }),
      }),
    );
  });

  it("updates only matching presign dialogs after success or failure", () => {
    const result = presignResult();
    const context = {
      source,
      key: "docs/report.json",
      expires: 120,
    };
    const dialog = presignDialog();
    const other = presignDialog({ key: "docs/other.json" });

    expect(applyPresignSubmitResult(dialog, context, result)).toEqual({
      ...dialog,
      expires: 120,
      result,
    });
    expect(applyPresignSubmitResult(other, context, result)).toBe(other);
    expect(applyPresignSubmitFailure(dialog, context)).toEqual({ ...dialog, expires: 120 });
    expect(closeStalePresignSubmitDialog(dialog, source)).toEqual({ kind: "none" });
  });

  it("formats normalized, error, and generic presign failure statuses", () => {
    const normalized: NormalizedError = {
      category: "session-expired",
      title: "Session expired",
      message: "The session token is expired.",
      hint: "Refresh credentials and try again.",
    };

    expect(presignSubmitFailureStatus(normalized)).toBe("The session token is expired.");
    expect(presignSubmitFailureStatus(new Error("Signer unavailable."))).toBe(
      "Signer unavailable.",
    );
    expect(presignSubmitFailureStatus("signer closed unexpectedly")).toBe(
      "Presigned URL generation failed.",
    );
    expect(PRESIGN_SUBMIT_STALE_STATUS).toBe(
      "Presign selection changed. Select the object again to create a presigned URL.",
    );
  });
});
