import type { PaletteCommandRunnerContext } from "./paletteCommandRunnerTypes.js";
import { dialogSourceFromTab } from "../state/dialogSourceFactories.js";

export async function runPaletteObjectCommand(
  context: PaletteCommandRunnerContext,
  value: string,
): Promise<boolean> {
  const selectedRow = context.selectedRows[0];
  if (value === "download") {
    await context.requestDownload();
    return true;
  }
  if (value === "download-options") {
    await context.requestDownload(true);
    return true;
  }
  if (value === "upload") {
    await context.requestUpload();
    return true;
  }
  if (value === "delete-selection") {
    await context.requestDelete();
    return true;
  }
  if (value === "rename-selection") {
    context.openRenameDialog();
    return true;
  }
  if (value === "copy-selection") {
    context.openCopySelectionDialog(context.selectedRows);
    return true;
  }
  if (value === "calculate-folder-size") {
    const source = dialogSourceFromTab(context.activeTab);
    if (source) {
      await context.calculateFolderSize(context.selectedRows, source);
    }
    return true;
  }
  if (value === "preview-object") {
    if (selectedRow) {
      await context.previewObject(selectedRow.key);
    }
    return true;
  }
  if (value === "edit-tags") {
    if (selectedRow) {
      await context.openTagsDialog(selectedRow.key);
    }
    return true;
  }
  if (value === "edit-metadata") {
    if (selectedRow) {
      await context.openMetadataDialog(selectedRow.key);
    }
    return true;
  }
  if (value === "presign-object") {
    if (selectedRow) {
      await context.openPresignDialog(selectedRow.key);
    }
    return true;
  }
  if (value === "select-all") {
    await context.selectAllLoaded();
    return true;
  }
  if (value === "copy-key") {
    if (selectedRow) {
      await context.copySelection("key");
    }
    return true;
  }
  if (value === "copy-public-url") {
    if (
      context.activeTab?.bucket &&
      context.selectedRows.length === 1 &&
      context.selectedRows[0]?.type !== "prefix"
    ) {
      await context.copySelection("public-url");
    }
    return true;
  }
  if (value === "copy-uri") {
    if (context.activeTab?.bucket) {
      await context.copySelection("uri");
    }
    return true;
  }
  return false;
}
