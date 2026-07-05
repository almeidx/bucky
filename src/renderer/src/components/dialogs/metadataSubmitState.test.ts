import { describe, expect, it } from "vitest";
import { planMetadataSubmit } from "./metadataSubmitState.js";
import {
  activeTab,
  connectionId,
  metadataDialog,
  source,
} from "./objectDetailSubmitStateTestHelpers.js";

describe("metadataSubmitState planning", () => {
  it("ignores non-metadata dialogs and detects stale metadata selections", () => {
    const dialog = metadataDialog();

    expect(planMetadataSubmit({ kind: "none" }, activeTab())).toEqual({ kind: "noop" });
    expect(planMetadataSubmit(dialog, activeTab({ prefix: "archive/" }))).toEqual({
      kind: "stale",
      dialog,
    });
  });

  it("blocks metadata submissions with restore warnings, invalid input, duplicates, or no changes", () => {
    expect(planMetadataSubmit(metadataDialog({ storageClass: "GLACIER" }), activeTab())).toEqual({
      kind: "noop",
    });
    expect(
      planMetadataSubmit(metadataDialog({ userMetadata: "x-amz-meta-=" }), activeTab()),
    ).toEqual({
      kind: "noop",
    });
    expect(
      planMetadataSubmit(
        metadataDialog({ contentType: "application/json", userMetadata: "Owner=ops\nowner=dev" }),
        activeTab(),
      ),
    ).toEqual({ kind: "noop" });
    expect(
      planMetadataSubmit(
        metadataDialog({
          contentType: "application/json",
          original: { contentType: "application/json", userMetadata: {} },
        }),
        activeTab(),
      ),
    ).toEqual({ kind: "noop" });
  });

  it("builds normalized metadata rewrite requests", () => {
    const dialog = metadataDialog({
      contentType: " application/problem+json ",
      contentDisposition: ' attachment; filename="report.json" ',
      contentEncoding: " gzip ",
      cacheControl: " max-age=3600 ",
      userMetadata: "x-amz-meta-owner=ops\nteam=platform",
    });

    expect(planMetadataSubmit(dialog, activeTab())).toEqual({
      kind: "submit",
      dialog,
      request: {
        connectionId,
        bucket: source.bucket,
        key: "docs/report.json",
        storageClass: "Standard",
        contentType: "application/problem+json",
        contentDisposition: 'attachment; filename="report.json"',
        contentEncoding: "gzip",
        cacheControl: "max-age=3600",
        userMetadata: { owner: "ops", team: "platform" },
      },
    });
  });
});
