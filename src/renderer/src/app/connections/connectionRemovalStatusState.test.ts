import { describe, expect, it } from "vitest";
import {
  STALE_CONNECTION_REMOVAL_CLEANUP_STATUS,
  STALE_CONNECTION_REMOVAL_STATUS,
  connectionRemovalCleanupFailedStatus,
  connectionRemovalFailedStatus,
} from "./connectionRemovalState.js";

describe("connection removal status state", () => {
  it("builds removal and cleanup failure statuses", () => {
    expect(connectionRemovalFailedStatus(new Error("Fallback selection failed."))).toBe(
      "Connection removed, but the next connection did not open: Fallback selection failed.",
    );
    expect(connectionRemovalCleanupFailedStatus(new Error("State store unavailable."))).toBe(
      "Connection removal cleanup failed: State store unavailable.",
    );
  });

  it("exposes stale cleanup status copy", () => {
    expect(STALE_CONNECTION_REMOVAL_CLEANUP_STATUS).toBe(
      "Tab context changed. Repeat the tab action to continue.",
    );
    expect(STALE_CONNECTION_REMOVAL_STATUS).toBe(
      "Connection changed. Open connection settings again to continue.",
    );
  });
});
