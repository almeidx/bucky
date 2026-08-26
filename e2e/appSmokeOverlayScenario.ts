import { expect, type Page } from "@playwright/test";
import {
  expectContextMenuInsideViewport,
  expectContextMenuFitsItsBox,
} from "./appSmokeMenuVisualAssertions.js";
import {
  expectDiagnosticsPanelLayout,
  expectPreviewPopoverLayout,
} from "./appSmokeOverlayVisualAssertions.js";

export async function exerciseOverlayScenario(page: Page): Promise<void> {
  const inspector = page.locator("aside.inspector");
  const manifestObjectRow = page.locator(".object-table").getByText("manifest.json").first();
  const previewDialog = page.getByRole("dialog", { name: "manifest.json" });

  await page.keyboard.press("Control+I");
  await expect(inspector).toHaveCount(0);
  await page.keyboard.press("Space");
  await expect(inspector).toHaveCount(0);
  await expect(previewDialog.locator(".preview-text")).toContainText('"status": "ok"');
  await page.keyboard.press("Control+F");
  const previewFind = previewDialog.getByRole("textbox", { name: "Find in preview" });
  await expect(previewFind).toBeFocused();
  await previewFind.fill("status");
  await expect(previewDialog.getByText("1 of 1")).toBeVisible();
  await expect(previewDialog.locator(".preview-find-match")).toContainText("status");
  await expect(previewDialog.locator(".preview-find-match")).toHaveAttribute(
    "aria-current",
    "true",
  );
  await expectPreviewPopoverLayout(previewDialog);
  await page.keyboard.press("Escape");
  await expect(previewDialog).toHaveCount(0);
  await expect(page.getByLabel("Object list")).toBeFocused();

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
  await expectContextMenuFitsItsBox(page);
  await selectionMenu.getByRole("menuitem", { name: "Preview" }).click();
  await expect(previewDialog.locator(".preview-text")).toContainText('"status": "ok"');
  await previewDialog.getByRole("button", { name: "Close preview" }).click();
  await expect(previewDialog).toHaveCount(0);
  await expect(page.getByLabel("Object list")).toBeFocused();

  await page.getByLabel("Open diagnostics").click();
  const diagnostics = page.getByRole("dialog", { name: "Diagnostics" });
  await expect(diagnostics).toBeVisible();
  await expect(diagnostics.getByRole("switch", { name: "Verbose logging" })).toBeFocused();
  await expect(diagnostics.getByText("List prefix", { exact: true })).toBeVisible();
  await expect(diagnostics.getByText("The provider denied list prefix.")).toBeVisible();
  await expect(diagnostics.locator("time")).toHaveAttribute("datetime", "2026-06-06T00:00:00.000Z");
  await expect(diagnostics.getByText("example-backups", { exact: true })).toHaveCount(0);
  const details = diagnostics.getByRole("button", { name: /Toggle details for List prefix at/u });
  await details.click();
  await expect(details).toHaveAttribute("aria-expanded", "true");
  await expect(diagnostics.getByText("AWS", { exact: true })).toBeVisible();
  await expect(diagnostics.getByText("example-backups", { exact: true })).toBeVisible();
  await expect(diagnostics.getByText("https://s3.amazonaws.com")).toBeVisible();
  await expect(diagnostics.getByText("us-east-1")).toBeVisible();
  const statusDetail = diagnostics
    .getByText("HTTP status", { exact: true })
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
  await expectDiagnosticsPanelLayout(diagnostics);
  await page.setViewportSize({ width: 960, height: 640 });
  await expectDiagnosticsPanelLayout(diagnostics);
  await page.setViewportSize({ width: 1580, height: 1045 });
  await diagnostics.getByRole("switch", { name: "Verbose logging" }).click();
  await expect(diagnostics.getByText("File logging includes debug details.")).toBeVisible();
  await diagnostics.getByRole("button", { name: "Close" }).click();
  await expect(diagnostics).toHaveCount(0);
  await expect(page.getByLabel("Open diagnostics")).toBeFocused();
}
