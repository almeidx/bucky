import { describe, expect, it } from "vitest";
import {
  localDownloadPath,
  localUploadPathBasename,
  suggestedDownloadFilePath,
} from "./transferPathHelpers.js";

describe("transferPathHelpers", () => {
  it("keeps upload and download path helpers available from the compatibility barrel", () => {
    expect(localUploadPathBasename("/tmp/archive/report.csv")).toBe("report.csv");
    expect(suggestedDownloadFilePath("/tmp/downloads", "logs/app.log", "directory")).toBe(
      "/tmp/downloads/app.log",
    );
    expect(localDownloadPath("", "logs/app.log")).toBe("logs/app.log");
  });
});
