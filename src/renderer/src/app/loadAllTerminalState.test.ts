import { describe, expect, it } from "vitest";
import { objectRows } from "./loadAllStateTestFixtures.js";
import { canceledLoadAllObjectPage, loadAllSoftCeilingObjectPage } from "./loadAllTerminalState.js";

describe("loadAllTerminalState", () => {
  it("builds canceled and row-ceiling pages with count-based statuses", () => {
    const rows = objectRows(1200);
    const snapshot = {
      rows,
      continuationToken: "next-page",
      isTruncated: true,
    };

    expect(canceledLoadAllObjectPage(snapshot)).toEqual({
      rows,
      continuationToken: "next-page",
      isTruncated: true,
      loading: false,
      status: `Load all canceled after ${rows.length.toLocaleString()} loaded.`,
      fullyLoaded: false,
    });
    expect(loadAllSoftCeilingObjectPage(snapshot)).toEqual({
      rows,
      continuationToken: "next-page",
      isTruncated: true,
      loading: false,
      status: `Loaded ${rows.length.toLocaleString()} rows; row soft ceiling reached.`,
      fullyLoaded: false,
    });
  });
});
