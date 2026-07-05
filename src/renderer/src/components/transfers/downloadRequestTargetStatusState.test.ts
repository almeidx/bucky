import { describe, expect, it } from "vitest";
import {
  downloadStartFailedStatus,
  downloadTargetCheckFailedStatus,
  downloadTargetCheckIntent,
} from "./downloadRequestTargetState.js";

describe("download request target status state", () => {
  it("opens options when the stored-default target already exists", () => {
    expect(downloadTargetCheckIntent(true)).toBe("open-dialog");
  });

  it("starts the stored-default request when the target is available", () => {
    expect(downloadTargetCheckIntent(false)).toBe("start-default");
  });

  it("formats target-check and start failure statuses", () => {
    expect(downloadTargetCheckFailedStatus(new Error("Path probe unavailable."))).toBe(
      "Download target check failed: Path probe unavailable.",
    );
    expect(downloadStartFailedStatus(new Error("Download queue unavailable."))).toBe(
      "Download start failed: Download queue unavailable.",
    );
  });
});
