import { describe, expect, it } from "vitest";
import type { ConnectionId } from "../../../../shared/types.js";
import { startupRegionMismatchDialogState } from "./startupPrefixState.js";
import { connection, regionError, snapshot, tab } from "./startupPrefixStateTestHelpers.js";

describe("startup prefix region dialog guards", () => {
  it("suppresses startup region mismatch dialogs for ineligible errors and tabs", () => {
    expect(
      startupRegionMismatchDialogState({
        active: tab(),
        error: { ...regionError, category: "network" },
        snapshot: snapshot([connection()]),
      }),
    ).toBeUndefined();
    expect(
      startupRegionMismatchDialogState({
        active: tab(),
        error: { ...regionError, correctRegion: "   " },
        snapshot: snapshot([connection()]),
      }),
    ).toBeUndefined();
    expect(
      startupRegionMismatchDialogState({
        active: tab({ connectionId: undefined }),
        error: regionError,
        snapshot: snapshot([connection()]),
      }),
    ).toBeUndefined();
    expect(
      startupRegionMismatchDialogState({
        active: tab({ connectionId: "missing-connection" as ConnectionId }),
        error: regionError,
        snapshot: snapshot([connection()]),
      }),
    ).toBeUndefined();
    expect(
      startupRegionMismatchDialogState({
        active: tab({ bucket: undefined }),
        error: regionError,
        snapshot: snapshot([connection()]),
      }),
    ).toBeUndefined();
    expect(
      startupRegionMismatchDialogState({
        active: tab(),
        error: regionError,
        snapshot: snapshot([connection({ bucketRegions: { "example-backups": "eu-west-1" } })]),
      }),
    ).toBeUndefined();
    expect(
      startupRegionMismatchDialogState({
        active: tab(),
        error: regionError,
        snapshot: snapshot([connection({ provider: "cloudflare-r2", region: "auto" })]),
      }),
    ).toBeUndefined();
    expect(
      startupRegionMismatchDialogState({
        active: tab(),
        error: regionError,
        snapshot: snapshot([connection({ provider: "minio", region: "us-east-1" })]),
      }),
    ).toBeUndefined();
  });
});
