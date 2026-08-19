import { describe, expect, it } from "vitest";
import {
  connection,
  connectionId,
  makeState,
  objectPage,
  regionError,
  retryTab,
  tabId,
} from "./regionAdoptionStateTestHelpers.js";
import {
  STALE_REGION_ADOPTION_STATUS,
  isStaleRegionAdoptionDialog,
  regionAdoptionPromptState,
  regionAdoptionRetryTarget,
  regionAdoptionSaveFailureObjectPage,
  staleRegionAdoptionObjectPage,
} from "./regionAdoptionState.js";

describe("regionAdoptionPromptState", () => {
  it("builds prompt dialog state for adoptable region mismatch errors", () => {
    const tab = retryTab();

    expect(
      regionAdoptionPromptState({
        connections: [connection()],
        error: regionError(),
        retryTab: tab,
        options: { bucket: "archive-bucket", retryPath: "s3://archive-bucket/logs/" },
      }),
    ).toEqual({
      dialog: {
        kind: "region-mismatch",
        connectionId,
        bucket: "archive-bucket",
        currentRegion: "us-west-1",
        correctRegion: "eu-west-1",
        retryTab: tab,
        retryPath: "s3://archive-bucket/logs/",
      },
      objectPageStatus: "The bucket appears to live in a different region.",
    });
  });

  it.each([
    {
      name: "retried adoption attempts",
      connections: () => [connection()],
      error: () => regionError(),
      options: { regionAdoptionAttempted: true },
    },
    {
      name: "non-region errors",
      connections: () => [connection()],
      error: () => regionError({ category: "network" }),
      options: undefined,
    },
    {
      name: "provider-inert regions",
      connections: () => [connection({ provider: "cloudflare-r2", region: "auto" })],
      error: () => regionError(),
      options: undefined,
    },
    {
      name: "already remembered bucket regions",
      connections: () => [connection({ bucketRegions: { "example-backups": "eu-west-1" } })],
      error: () => regionError(),
      options: undefined,
    },
    {
      name: "blank detected regions",
      connections: () => [connection()],
      error: () => regionError({ correctRegion: "   " }),
      options: undefined,
    },
  ])("suppresses prompts for $name", ({ connections, error, options }) => {
    expect(
      regionAdoptionPromptState({
        connections: connections(),
        error: error(),
        retryTab: retryTab(),
        options,
      }),
    ).toBeUndefined();
  });
});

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

describe("region adoption status state", () => {
  it("builds region adoption status page updates", () => {
    const page = objectPage();

    expect(regionAdoptionSaveFailureObjectPage(page, "Config store unavailable.")).toEqual({
      ...page,
      status: "Bucket region save failed: Config store unavailable.",
    });
    expect(staleRegionAdoptionObjectPage(page)).toEqual({
      ...page,
      status: STALE_REGION_ADOPTION_STATUS,
    });
  });
});
