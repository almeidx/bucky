import { expect, type Page } from "@playwright/test";
import { expectSwitchGeometry } from "./appSmokeDialogVisualAssertions.js";
import {
  expectContextMenuInsideViewport,
  expectContextMenuPixels,
} from "./appSmokeMenuVisualAssertions.js";
import {
  expectDiagnosticsPanelPixels,
  expectPreviewPopoverLayout,
  expectPreviewPopoverPixels,
} from "./appSmokeOverlayVisualAssertions.js";

export async function exerciseOverlayScenario(page: Page): Promise<void> {
  const inspector = page.locator("aside.inspector");
  const manifestObjectRow = page.locator(".object-table").getByText("manifest.json").first();
  const previewDialog = page.getByRole("dialog", { name: "manifest.json" });

  await page.keyboard.press("Control+I");
  await expect(inspector).toHaveAttribute("aria-hidden", "true");
  await page.keyboard.press("Space");
  await expect(inspector).toHaveAttribute("aria-hidden", "true");
  await expect(previewDialog.locator(".preview-text")).toContainText('"status": "ok"');
  await page.keyboard.press("Control+F");
  const previewFind = previewDialog.getByRole("textbox", { name: "Find in preview" });
  await expect(previewFind).toBeFocused();
  await previewFind.fill("status");
  await expect(previewDialog.getByText("1 match")).toBeVisible();
  await expect(previewDialog.locator(".preview-find-match")).toContainText("status");
  await expectPreviewPopoverLayout(previewDialog);
  await expectPreviewPopoverPixels(previewDialog);
  await page.keyboard.press("Escape");
  await expect(previewDialog).toHaveCount(0);

  const viewport = page.viewportSize();
  if (!viewport) {
    throw new Error("Expected a configured viewport for the context-menu scenario.");
  }
  await manifestObjectRow.dispatchEvent("contextmenu", {
    bubbles: true,
    button: 2,
    cancelable: true,
    clientX: viewport.width - 1,
    clientY: viewport.height - 1,
  });
  const selectionMenu = page.getByRole("menu", { name: "Selection actions" });
  await expect(selectionMenu).toBeVisible();
  await expectContextMenuInsideViewport(page);
  await expectContextMenuPixels(page);
  await selectionMenu.getByRole("menuitem", { name: "Preview" }).click();
  await expect(previewDialog.locator(".preview-text")).toContainText('"status": "ok"');
  await page.keyboard.press("Escape");
  await expect(previewDialog).toHaveCount(0);

  await page.getByLabel("Open diagnostics").click();
  const diagnostics = page.getByRole("dialog", { name: "Diagnostics" });
  await expect(diagnostics).toBeVisible();
  await expect(diagnostics.getByText("list-prefix")).toBeVisible();
  await expect(diagnostics.getByText("The provider denied list prefix.")).toBeVisible();
  await expect(diagnostics.getByText("https://s3.amazonaws.com")).toBeVisible();
  await expect(diagnostics.getByText("us-east-1")).toBeVisible();
  const statusDetail = diagnostics
    .getByText("Status", { exact: true })
    .locator("xpath=ancestor::*[@data-slot='item'][1]");
  await expect(statusDetail).toContainText("403");
  await expect(diagnostics.getByText("REQ-E2E-LIST")).toBeVisible();
  const durationDetail = diagnostics
    .getByText("Duration", { exact: true })
    .locator("xpath=ancestor::*[@data-slot='item'][1]");
  const retriesDetail = diagnostics
    .getByText("Retries", { exact: true })
    .locator("xpath=ancestor::*[@data-slot='item'][1]");
  await expect(durationDetail).toContainText("18 ms");
  await expect(retriesDetail).toContainText("1");
  await expect(diagnostics.locator("pre")).toContainText("X-Amz-Signature");
  await expect(diagnostics.locator("pre")).toContainText("[REDACTED]");
  await expect(diagnostics.locator("pre")).not.toContainText("RAW_E2E_SECRET");
  await expectDiagnosticsPanelPixels(diagnostics);
  await diagnostics.getByRole("switch", { name: "Verbose logging" }).click();
  await expect(diagnostics.getByText("Debug log lines are enabled.")).toBeVisible();
  await expectSwitchGeometry(diagnostics, 1);
  await page.getByLabel("Close diagnostics").click();
  await expect(diagnostics).toHaveCount(0);
}
