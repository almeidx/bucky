import { describe, expect, it } from "vitest";
import { makeMetadataDialog } from "./metadataDialogStateTestFixtures.js";
import {
  metadataDialogHasChanges,
  metadataDialogHasDuplicateUserMetadata,
  metadataDialogHasInvalidUserMetadata,
  metadataDialogOperationalWarnings,
  metadataDialogUserMetadataWarnings,
  metadataDialogWarnings,
} from "./metadataRewriteValidationState.js";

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
