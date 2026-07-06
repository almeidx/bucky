import { describe, expect, it } from "vitest";
import {
  connection,
  connectionId,
  regionError,
  retryTab,
} from "./regionAdoptionStateTestHelpers.js";
import { regionAdoptionPromptState } from "./regionAdoptionState.js";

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

  it("suppresses prompts for retried, non-region, provider-inert, and already remembered cases", () => {
    const tab = retryTab();

    expect(
      regionAdoptionPromptState({
        connections: [connection()],
        error: regionError(),
        retryTab: tab,
        options: { regionAdoptionAttempted: true },
      }),
    ).toBeUndefined();
    expect(
      regionAdoptionPromptState({
        connections: [connection()],
        error: regionError({ category: "network" }),
        retryTab: tab,
      }),
    ).toBeUndefined();
    expect(
      regionAdoptionPromptState({
        connections: [connection({ provider: "cloudflare-r2", region: "auto" })],
        error: regionError(),
        retryTab: tab,
      }),
    ).toBeUndefined();
    expect(
      regionAdoptionPromptState({
        connections: [
          connection({
            bucketRegions: { "example-backups": "eu-west-1" },
          }),
        ],
        error: regionError(),
        retryTab: tab,
      }),
    ).toBeUndefined();
    expect(
      regionAdoptionPromptState({
        connections: [connection()],
        error: regionError({ correctRegion: "   " }),
        retryTab: tab,
      }),
    ).toBeUndefined();
  });
});
