import { describe, expect, it } from "vitest";
import type { NormalizedError } from "../../../../shared/types.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import {
  transferActivityActionFailedObjectPage,
  transferActivityActionFailedStatus,
} from "./transferActivityActionState.js";

describe("transferActivityActionState", () => {
  it("builds failure statuses for local path actions", () => {
    expect(
      transferActivityActionFailedStatus("Copy local path", new Error("Clipboard denied.")),
    ).toBe("Copy local path failed: Clipboard denied.");
    expect(
      transferActivityActionFailedStatus("Open local path", "Portal denied local file access."),
    ).toBe("Open local path failed: Portal denied local file access.");
    expect(
      transferActivityActionFailedStatus(
        "Reveal local path",
        normalizedError("Portal request failed."),
      ),
    ).toBe("Reveal local path failed: Portal request failed.");
  });

  it("builds failure statuses for transfer and operation actions", () => {
    expect(
      transferActivityActionFailedStatus("Cancel transfer", new Error("Cancel expired.")),
    ).toBe("Cancel transfer failed: Cancel expired.");
    expect(
      transferActivityActionFailedStatus("Retry transfer", new Error("Partial file missing.")),
    ).toBe("Retry transfer failed: Partial file missing.");
    expect(transferActivityActionFailedStatus("Cancel operation", new Error("Rejected."))).toBe(
      "Cancel operation failed: Rejected.",
    );
    expect(transferActivityActionFailedStatus("Retry operation", undefined)).toBe(
      "Retry operation failed: Action failed.",
    );
  });

  it("builds object-page status updates without dropping current rows", () => {
    expect(
      transferActivityActionFailedObjectPage(
        objectPage(),
        "Retry operation",
        new Error("Retry context expired."),
      ),
    ).toEqual({
      ...objectPage(),
      status: "Retry operation failed: Retry context expired.",
    });
  });
});

function normalizedError(message: string): NormalizedError {
  return {
    category: "network",
    hint: "Check the local runtime integration.",
    message,
    title: "Transfer action failed",
  };
}

function objectPage(): ObjectPageState {
  return {
    rows: [
      {
        id: "object:logs/report.txt",
        type: "object",
        key: "logs/report.txt",
        displayName: "report.txt",
      },
    ],
    isTruncated: false,
    loading: false,
    status: "Loaded logs.",
    fullyLoaded: true,
  };
}
