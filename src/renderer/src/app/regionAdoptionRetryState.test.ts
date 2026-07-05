import { describe, expect, it } from "vitest";
import {
  connection,
  connectionId,
  makeState,
  regionError,
  retryTab,
  tabId,
} from "./regionAdoptionStateTestHelpers.js";
import {
  isStaleRegionAdoptionDialog,
  regionAdoptionPromptState,
  regionAdoptionRetryTarget,
} from "./regionAdoptionState.js";

describe("region adoption retry state", () => {
  it("classifies stale dialogs and retry targets from active tab and snapshot state", () => {
    const tab = retryTab();
    const dialog = regionAdoptionPromptState({
      connections: [connection()],
      error: regionError(),
      retryTab: tab,
      options: { retryPath: "s3://example-backups/logs/" },
    })!.dialog;

    expect(isStaleRegionAdoptionDialog(dialog, tab)).toBe(false);
    expect(isStaleRegionAdoptionDialog(dialog, { ...tab, prefix: "archive/" })).toBe(true);
    expect(regionAdoptionRetryTarget(dialog, tab, makeState(tab))).toEqual({
      retryPath: "s3://example-backups/logs/",
      retryTab: tab,
      source: {
        bucket: "example-backups",
        connectionId,
        prefix: "logs/",
        tabId,
      },
    });
    expect(
      regionAdoptionRetryTarget(dialog, tab, makeState({ ...tab, prefix: "archive/" })),
    ).toBeUndefined();
  });
});
