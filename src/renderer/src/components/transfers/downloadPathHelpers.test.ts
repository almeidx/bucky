import { describe, expect, it } from "vitest";
import { localDownloadPath, suggestedDownloadFilePath } from "./downloadPathHelpers.js";

describe("downloadPathHelpers", () => {
  it("builds suggested local download paths", () => {
    expect(suggestedDownloadFilePath("/tmp/downloads", "logs/app.log", "directory")).toBe(
      "/tmp/downloads/app.log",
    );
    expect(suggestedDownloadFilePath("/tmp/custom.log", "logs/app.log", "file")).toBe(
      "/tmp/custom.log",
    );
    expect(suggestedDownloadFilePath("", "logs/", "directory")).toBe("logs");
  });

  it("builds resolved local download paths relative to the stripped prefix", () => {
    expect(localDownloadPath("/tmp/downloads/", "logs/app.log", "logs/")).toBe(
      "/tmp/downloads/app.log",
    );
    expect(localDownloadPath("/tmp/downloads/", "logs/app.log", "")).toBe(
      "/tmp/downloads/logs/app.log",
    );
    expect(localDownloadPath("/", "logs/app.log", "logs/")).toBe("/app.log");
    expect(localDownloadPath("", "logs/app.log", "")).toBe("logs/app.log");
  });
});
