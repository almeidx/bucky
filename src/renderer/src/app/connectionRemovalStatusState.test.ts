import { describe, expect, it } from "vitest";
import {
  STALE_CONNECTION_REMOVAL_CLEANUP_STATUS,
  connectionRemovalCleanupFailedStatus,
  connectionRemovalFailedStatus,
} from "./connectionRemovalState.js";

describe("connection removal status state", () => {
  it("builds removal and cleanup failure statuses", () => {
    expect(connectionRemovalFailedStatus(new Error("Secret deletion failed."))).toBe(
      "Connection removal failed: Secret deletion failed.",
    );
    expect(connectionRemovalCleanupFailedStatus(new Error("State store unavailable."))).toBe(
      "Connection removal cleanup failed: State store unavailable.",
    );
  });

  it("exposes stale cleanup status copy", () => {
    expect(STALE_CONNECTION_REMOVAL_CLEANUP_STATUS).toBe(
      "Tab context changed. Repeat the tab action to continue.",
    );
  });
});
