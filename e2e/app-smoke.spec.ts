import { expect, test } from "@playwright/test";
import {
  expectCheckboxGeometry,
  expectUploadDialogPixels,
  expectUploadDragHighlightPixels,
} from "./appSmokeDialogVisualAssertions.js";
import {
  expectMetadataRewriteDialogPixels,
  expectRenameFileDialogPixels,
} from "./appSmokeMutationDialogVisualAssertions.js";
import { expectTransferDrawerPixels } from "./appSmokeOverlayVisualAssertions.js";
import { exerciseOverlayScenario } from "./appSmokeOverlayScenario.js";
import { exerciseShellScenario } from "./appSmokeShellScenario.js";
import { launchBuckyE2eApp } from "./electronApp.js";

test.setTimeout(60_000);

test("boots the Electron explorer shell with the preload bridge and renderer", async () => {
  const { app, close } = await launchBuckyE2eApp();

  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 1580, height: 1045 });
    await expect(page).toHaveTitle("Bucky");

    await exerciseShellScenario(page);

    const inspector = page.locator("aside.inspector");
    const objectList = page.getByLabel("Object list");
    const manifestObjectRow = page.locator(".object-table").getByText("manifest.json").first();
    await page.keyboard.press("F2");
    const renameDialog = page.getByRole("dialog", { name: "Rename File dialog" });
    await expect(
      renameDialog.getByRole("heading", { exact: true, name: "Rename File" }),
    ).toBeVisible();
    await expect(renameDialog.getByText("Bucket root")).toBeVisible();
    await expect(renameDialog.getByLabel("New file name")).toHaveValue("manifest.json");
    await expect(renameDialog.getByLabel("Rename file")).toBeDisabled();
    await renameDialog.getByLabel("Remote conflict policy").selectOption("overwrite");
    await expect(renameDialog.getByLabel("Remote conflict policy")).toHaveValue("overwrite");
    await expect(renameDialog.getByText("Overwrite policy may replace this object:")).toBeVisible();
    await expectRenameFileDialogPixels(renameDialog);
    await page.keyboard.press("Escape");
    await expect(renameDialog).toHaveCount(0);

    await inspector.getByLabel("Rewrite metadata").click();
    const metadataDialog = page.getByRole("dialog", { name: "Metadata Rewrite dialog" });
    await expect(
      metadataDialog.getByRole("heading", { exact: true, name: "Metadata Rewrite" }),
    ).toBeVisible();
    await metadataDialog
      .getByRole("textbox", { name: "User metadata" })
      .fill("x-amz-meta-owner=ops\nx-amz-meta-env=stage");
    await expectMetadataRewriteDialogPixels(metadataDialog);
    await page.keyboard.press("Escape");
    await expect(metadataDialog).toHaveCount(0);

    await exerciseOverlayScenario(page);

    await manifestObjectRow.click();
    await objectList.focus();
    await page.keyboard.press("Control+K");
    await page.getByRole("textbox", { name: "Command palette" }).fill("presigned");
    await page
      .locator(".palette-results")
      .getByRole("button", { name: "Create Presigned URL" })
      .click();
    const presignDialog = page.getByRole("dialog", { name: "Presigned GET dialog" });
    await expect(presignDialog).toBeVisible();
    await presignDialog.getByLabel("Download filename").fill("manifest.json");
    await presignDialog.getByLabel("Generate presigned URL").click();
    await expect(presignDialog.getByText("900 seconds")).toBeVisible();
    await expect(presignDialog.getByRole("textbox", { name: "Presigned URL" })).toHaveValue(
      "https://signed.example.test/manifest.json",
    );
    await page.keyboard.press("Escape");
    await expect(presignDialog).toHaveCount(0);

    await page.keyboard.press("Control+L");
    await expect(page.getByLabel("Path or S3 URI")).toBeFocused();

    await manifestObjectRow.click();
    await objectList.focus();
    await page.keyboard.press("Control+K");
    await page.getByRole("textbox", { name: "Command palette" }).fill("download");
    await expect(page.getByRole("button", { name: "Download Selection" })).toBeVisible();
    await page.keyboard.press("Escape");

    await manifestObjectRow.click();
    await objectList.focus();
    await page.keyboard.press("Control+D");
    const downloadDialog = page.getByRole("dialog", { name: "Download dialog" });
    await expect(
      downloadDialog.getByRole("heading", { exact: true, name: "Download" }),
    ).toBeVisible();
    await expect(downloadDialog.getByLabel("Start download")).toBeVisible();
    await downloadDialog.getByLabel("Local conflict policy").selectOption("overwrite");
    await expect(downloadDialog.getByLabel("Local conflict policy")).toHaveValue("overwrite");
    await downloadDialog.getByLabel("Always ask for download destination").check();
    await expect(downloadDialog.getByLabel("Always ask for download destination")).toBeChecked();
    await downloadDialog.getByLabel("Always ask for download destination").uncheck();
    await expect(
      downloadDialog.getByLabel("Always ask for download destination"),
    ).not.toBeChecked();
    const rememberDefaultDownloadDirectory = downloadDialog.getByLabel(
      "Remember as default download directory",
    );
    if ((await rememberDefaultDownloadDirectory.count()) > 0) {
      await rememberDefaultDownloadDirectory.check();
      await expect(rememberDefaultDownloadDirectory).toBeChecked();
      await rememberDefaultDownloadDirectory.uncheck();
      await expect(rememberDefaultDownloadDirectory).not.toBeChecked();
    }
    const downloadCheckboxCount = await downloadDialog.locator("[data-slot='checkbox']").count();
    expect(downloadCheckboxCount).toBeGreaterThanOrEqual(1);
    await expectCheckboxGeometry(downloadDialog, downloadCheckboxCount);
    await downloadDialog.getByLabel("Start download").click();

    const downloadReport = page
      .locator(".operation-report")
      .filter({ hasText: "Download · queued" });
    await expect(downloadReport).toBeVisible();
    await expect(downloadReport.getByText("Download queued.")).toBeVisible();
    await expect(page.locator(".drawer-header")).toContainText("Download queued.");
    await expectTransferDrawerPixels(page);
    await expect(page.locator(".modal-backdrop, [data-slot='dialog-overlay']")).toHaveCount(0);

    const uploadReports = page.locator(".operation-report").filter({ hasText: "Upload · queued" });
    await page.getByLabel("Upload files or folders").click();
    const pickerUploadDialog = page.getByRole("dialog", { name: "Upload dialog" });
    await expect(pickerUploadDialog).toBeVisible();
    await expect(
      pickerUploadDialog.getByText("/tmp/bucky-e2e-uploads/manifest.json"),
    ).toBeVisible();
    await expect(pickerUploadDialog.getByText("/tmp/bucky-e2e-uploads/site")).toBeVisible();
    await pickerUploadDialog.getByLabel("Remote conflict policy").selectOption("skip");
    await expect(pickerUploadDialog.getByLabel("Remote conflict policy")).toHaveValue("skip");
    await pickerUploadDialog.getByLabel("Start upload").click();
    await expect(uploadReports).toHaveCount(1);
    await expect(uploadReports.first().getByText("Upload queued.")).toBeVisible();

    const sidebar = page.locator(".sidebar");
    await sidebar.evaluate((element) => {
      const data = new DataTransfer();
      data.items.add(new File(["upload"], "drop-upload.txt"));
      element.dispatchEvent(
        new DragEvent("dragover", {
          bubbles: true,
          cancelable: true,
          dataTransfer: data,
        }),
      );
    });
    await expectUploadDragHighlightPixels(page);
    await sidebar.evaluate((element) => {
      const data = new DataTransfer();
      data.items.add(new File(["upload"], "drop-upload.txt"));
      element.dispatchEvent(
        new DragEvent("drop", {
          bubbles: true,
          cancelable: true,
          dataTransfer: data,
        }),
      );
    });
    const uploadDialog = page.getByRole("dialog", { name: "Upload dialog" });
    await expect(uploadDialog).toBeVisible();
    await expect(uploadDialog.getByText("drop-upload.txt")).toBeVisible();
    await expectUploadDialogPixels(uploadDialog);
    await uploadDialog.getByLabel("Start upload").click();
    await expect(uploadReports).toHaveCount(2);
    await expect(uploadReports.first().getByText("Upload queued.")).toBeVisible();
  } finally {
    await close();
  }
});
