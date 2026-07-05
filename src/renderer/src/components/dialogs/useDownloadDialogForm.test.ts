import { describe, expect, it } from "vitest";
import { downloadDialog } from "../../state/dialogSourceDialogTestFixtures.js";
import { downloadDialogFormValues, downloadDialogWithFormValues } from "./useDownloadDialogForm.js";

describe("useDownloadDialogForm helpers", () => {
  it("projects download dialog fields into form defaults", () => {
    expect(downloadDialogFormValues(downloadDialog())).toEqual({
      alwaysAsk: false,
      conflictPolicy: "rename",
      destination: "/tmp/downloads",
      rememberDefault: false,
    });
  });

  it("projects form values back onto the download dialog shape", () => {
    const dialog = downloadDialog();

    expect(
      downloadDialogWithFormValues(dialog, {
        alwaysAsk: true,
        conflictPolicy: "overwrite",
        destination: "/tmp/one-off",
        rememberDefault: true,
      }),
    ).toEqual({
      ...dialog,
      alwaysAsk: true,
      conflictPolicy: "overwrite",
      destination: "/tmp/one-off",
      rememberDefault: true,
    });
  });
});
