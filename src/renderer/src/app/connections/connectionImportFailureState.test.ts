import { describe, expect, it } from "vitest";
import {
  connectionImportDiscoveryFailedStatus,
  connectionImportFailedStatus,
  connectionImportStatusObjectPage,
} from "./connectionImportState.js";
import { objectPage } from "./connectionImportStateTestHelpers.js";

describe("connectionImportState failure statuses", () => {
  it("builds import status strings and object-page status updates", () => {
    expect(connectionImportFailedStatus(new Error("Import write failed."))).toBe(
      "Import failed: Import write failed.",
    );
    expect(connectionImportDiscoveryFailedStatus(new Error("Import scan failed."))).toBe(
      "Import discovery failed: Import scan failed.",
    );
    expect(connectionImportStatusObjectPage(objectPage(), "Import failed.")).toEqual({
      ...objectPage(),
      status: "Import failed.",
    });
  });
});
