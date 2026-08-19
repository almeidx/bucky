import { describe, expect, it } from "vitest";
import { makeMetadataDialog, metadataDialogSource } from "./metadataDialogStateTestFixtures.js";
import {
  metadataDialogHasChanges,
  metadataDialogHasDuplicateUserMetadata,
  metadataDialogHasInvalidUserMetadata,
  metadataDialogOperationalWarnings,
  metadataDialogUserMetadataWarnings,
  metadataDialogWarnings,
} from "./metadataRewriteValidationState.js";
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

describe("metadataRewriteValidationState", () => {
  it("detects unchanged metadata and reports no-change warnings", () => {
    const dialog = makeMetadataDialog({
      contentType: " application/json ",
      userMetadata: "Owner=ops\nproject=bucky",
      original: {
        contentType: "application/json",
        userMetadata: { Owner: "ops", project: "bucky" },
      },
    });

    expect(metadataDialogHasChanges(dialog)).toBe(false);
    expect(metadataDialogWarnings(dialog)).toEqual([
      expect.stringContaining("MetadataDirective=REPLACE"),
      "No metadata changes were provided.",
    ]);
  });

  it("allows metadata rewrites that clear existing values", () => {
    const dialog = makeMetadataDialog({
      original: {
        contentType: "application/json",
        userMetadata: { owner: "ops" },
      },
    });

    expect(metadataDialogHasChanges(dialog)).toBe(true);
    expect(metadataDialogWarnings(dialog)).toEqual([
      expect.stringContaining("MetadataDirective=REPLACE"),
    ]);
  });

  it("detects duplicate and invalid metadata keys", () => {
    const duplicateDialog = makeMetadataDialog({ userMetadata: "Owner=ops\nowner=dev" });
    const invalidDialog = makeMetadataDialog({ userMetadata: "=missing" });

    expect(metadataDialogHasDuplicateUserMetadata(duplicateDialog)).toBe(true);
    expect(metadataDialogWarnings(duplicateDialog)).toContain(
      "User metadata keys are case-insensitive and must be unique.",
    );
    expect(metadataDialogHasInvalidUserMetadata(invalidDialog)).toBe(true);
    expect(metadataDialogUserMetadataWarnings(duplicateDialog)).toEqual([
      "User metadata keys are case-insensitive and must be unique.",
    ]);
    expect(metadataDialogUserMetadataWarnings(invalidDialog)).toEqual([
      "User metadata keys cannot be empty.",
    ]);
    expect(metadataDialogOperationalWarnings(duplicateDialog)).not.toContain(
      "User metadata keys are case-insensitive and must be unique.",
    );
    expect(metadataDialogOperationalWarnings(duplicateDialog)).toEqual([
      expect.stringContaining("MetadataDirective=REPLACE"),
    ]);
  });
});
