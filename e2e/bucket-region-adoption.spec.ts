import { expect, test, type Locator } from "@playwright/test";
import { launchBuckyE2eApp } from "./electronApp.js";

test("returns direct-jump focus after canceling a long-bucket region prompt", async () => {
  const longBucket = "a".repeat(63);
  const detectedRegion = "eu-west-1-custom-partition-region-with-a-long-suffix";
  const path = `s3://${longBucket}/archive/report.csv`;
  const { app, close } = await launchBuckyE2eApp({
    BUCKY_E2E_DETECTED_REGION: detectedRegion,
    BUCKY_E2E_DIRECT_JUMP_REGION_MISMATCH_ONCE: "1",
  });

  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 375, height: 700 });
    const pathInput = page.getByLabel("Path or S3 URI");
    await expect(page.getByText("manifest.json")).toBeVisible();
    await pathInput.fill(path);
    await pathInput.press("Enter");

    const dialog = page.getByRole("alertdialog", { name: "Use Detected Region?" });
    await expect(dialog).toContainText(longBucket);
    await expect(dialog).toContainText(detectedRegion);
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await expectDialogWithinViewport(dialog, 375, 700);
    await page.keyboard.press("Escape");

    await expect(dialog).toHaveCount(0);
    await expect(pathInput).toBeFocused();
    await expect(pathInput).toHaveValue(path);
  } finally {
    await close();
  }
});

test("keeps pending adoption modal and makes a save failure retryable", async () => {
  const detectedRegion = "eu-west-1-custom-partition-region-with-a-long-suffix";
  const { app, close } = await launchBuckyE2eApp({
    BUCKY_E2E_DETECTED_REGION: detectedRegion,
    BUCKY_E2E_REGION_MISMATCH_ONCE: "1",
    BUCKY_E2E_REGION_SAVE_DELAY_MS: "300",
    BUCKY_E2E_REGION_SAVE_FAILURE_ONCE: "1",
  });

  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 375, height: 700 });
    const dialog = page.getByRole("alertdialog", { name: "Use Detected Region?" });
    await expect(dialog).toContainText(detectedRegion);
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await expectDialogWithinViewport(dialog, 375, 700);
    await dialog.getByRole("button", { name: "Save and Retry" }).click();

    const pending = dialog.getByRole("button", { name: "Saving and Retrying" });
    await expect(pending).toBeDisabled();
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();

    const failure = dialog.getByRole("alert", { name: "Action failed" });
    await expect(failure).toContainText("Config store unavailable.");
    const retry = dialog.getByRole("button", { name: "Try Again" });
    await expect(retry).toBeFocused();
    await retry.click();

    await expect(dialog).toHaveCount(0);
    await expect(page.getByText("manifest.json")).toBeVisible();
    await expect(page.getByLabel("Path or S3 URI")).toBeFocused();
  } finally {
    await close();
  }
});

async function expectDialogWithinViewport(
  dialog: Locator,
  width: number,
  height: number,
): Promise<void> {
  const box = await dialog.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(width);
  expect(box!.y + box!.height).toBeLessThanOrEqual(height);
  const overflow = await dialog.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth);
}
