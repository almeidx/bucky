import { describe, expect, it } from "vitest";
import type { RowCeilingDialogState } from "../../state/dialogState.js";
import { metadataDialog } from "./objectDetailSubmitStateTestHelpers.js";
import { renameDialog, renameObjectRow } from "./renameDialogStateTestFixtures.js";
import { metadataDialogWithFormValues } from "./useMetadataRewriteForm.js";
import {
  presignDialogFormValues,
  presignExpiryDialogValue,
  presignExpiryFieldValue,
} from "./usePresignDialogForm.js";
import { renameDialogWithFormValues } from "./useRenameDialogForm.js";
import {
  rowCeilingDialogFormValues,
  rowCeilingDialogWithFormValues,
} from "./useRowCeilingDialogForm.js";

describe("dialog form adapters", () => {
  it("uses blank field state for non-finite stored expiry values", () => {
    expect(presignDialogFormValues({ expires: Number.NaN, filename: "report.json" })).toEqual({
      expires: "",
      filename: "report.json",
    });
  });

  it("coerces expiry field values between input and dialog state", () => {
    expect(presignExpiryFieldValue("")).toBe("");
    expect(presignExpiryDialogValue("")).toBeNaN();
    expect(presignExpiryFieldValue("900")).toBe(900);
    expect(presignExpiryDialogValue(900)).toBe(900);
  });

  it("projects row-ceiling dialog fields to and from form values", () => {
    expect(rowCeilingDialogFormValues(rowCeilingDialog({ nextCeiling: 20_000 }))).toEqual({
      nextCeiling: 20_000,
    });
    expect(
      rowCeilingDialogWithFormValues(rowCeilingDialog(), { nextCeiling: 25_000 }),
    ).toMatchObject({ nextCeiling: 25_000 });
  });

  it("preserves batch rename dialogs without a single-object name", () => {
    const dialog = renameDialog({
      rows: [
        renameObjectRow,
        { ...renameObjectRow, id: "object:docs/other.txt", key: "docs/other.txt" },
      ],
      singleObjectName: undefined,
    });

    expect(
      renameDialogWithFormValues(dialog, {
        destinationBucket: "archive",
        destinationPrefix: "reports/",
        remoteConflictPolicy: "skip",
        singleObjectName: "ignored.txt",
        typed: "source-bucket",
      }),
    ).toEqual({
      ...dialog,
      destinationBucket: "archive",
      destinationPrefix: "reports/",
      remoteConflictPolicy: "skip",
      singleObjectName: undefined,
      typed: "source-bucket",
    });
  });

  it("projects form values back into a metadata dialog shape", () => {
    expect(
      metadataDialogWithFormValues(metadataDialog(), {
        cacheControl: "max-age=3600",
        contentDisposition: "attachment",
        contentEncoding: "br",
        contentType: "application/vnd.bucky+json",
        userMetadata: "team=platform",
      }),
    ).toMatchObject({
      cacheControl: "max-age=3600",
      contentDisposition: "attachment",
      contentEncoding: "br",
      contentType: "application/vnd.bucky+json",
      userMetadata: "team=platform",
    });
  });
});

function rowCeilingDialog(overrides: Partial<RowCeilingDialogState> = {}): RowCeilingDialogState {
  return {
    kind: "row-ceiling",
    ceiling: 10_000,
    loadedCount: 10_000,
    nextCeiling: 20_000,
    ...overrides,
  };
}
