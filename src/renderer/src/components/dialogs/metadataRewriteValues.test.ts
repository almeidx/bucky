import { describe, expect, it } from "vitest";
import { metadataDialogSource, makeMetadataDialog } from "./metadataDialogStateTestFixtures.js";
import {
  metadataDialogValuesEqual,
  metadataValuesFromDetails,
  metadataValuesFromDialog,
} from "./metadataRewriteValues.js";

describe("metadataRewriteValues", () => {
  it("normalizes metadata dialog values", () => {
    expect(
      metadataValuesFromDialog(
        makeMetadataDialog({
          contentType: " application/json ",
          userMetadata: "Owner=ops\nproject=bucky",
        }),
      ),
    ).toEqual({
      contentType: "application/json",
      contentDisposition: undefined,
      contentEncoding: undefined,
      cacheControl: undefined,
      userMetadata: { Owner: "ops", project: "bucky" },
    });
  });

  it("builds metadata values from object details", () => {
    expect(
      metadataValuesFromDetails({
        bucket: metadataDialogSource.bucket,
        key: "logs/app.json",
        escapedKey: "logs/app.json",
        s3Uri: "s3://example-backups/logs/app.json",
        size: 10,
        contentType: " text/plain ",
        metadata: { Owner: "ops" },
      }),
    ).toEqual({
      contentType: "text/plain",
      contentDisposition: undefined,
      contentEncoding: undefined,
      cacheControl: undefined,
      userMetadata: { Owner: "ops" },
    });
  });

  it("compares metadata values with stable user-metadata key ordering", () => {
    expect(
      metadataDialogValuesEqual(
        {
          contentType: "application/json",
          userMetadata: { owner: "ops", project: "bucky" },
        },
        {
          contentType: "application/json",
          userMetadata: { project: "bucky", owner: "ops" },
        },
      ),
    ).toBe(true);
    expect(
      metadataDialogValuesEqual(
        { contentType: "application/json", userMetadata: { owner: "ops" } },
        { contentType: "text/plain", userMetadata: { owner: "ops" } },
      ),
    ).toBe(false);
  });
});
