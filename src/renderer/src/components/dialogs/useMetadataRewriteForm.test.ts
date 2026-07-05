import { describe, expect, it } from "vitest";
import { metadataDialog } from "./objectDetailSubmitStateTestHelpers.js";
import {
  metadataDialogWithFormValues,
  metadataRewriteFormValues,
} from "./useMetadataRewriteForm.js";

describe("useMetadataRewriteForm helpers", () => {
  it("projects metadata dialog fields into form defaults", () => {
    const dialog = metadataDialog({
      cacheControl: "max-age=60",
      contentDisposition: "inline",
      contentEncoding: "gzip",
      contentType: "application/json",
      userMetadata: "owner=ops",
    });

    expect(metadataRewriteFormValues(dialog)).toEqual({
      cacheControl: "max-age=60",
      contentDisposition: "inline",
      contentEncoding: "gzip",
      contentType: "application/json",
      userMetadata: "owner=ops",
    });
  });

  it("projects form values back into a metadata dialog shape", () => {
    const dialog = metadataDialog();

    expect(
      metadataDialogWithFormValues(dialog, {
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
