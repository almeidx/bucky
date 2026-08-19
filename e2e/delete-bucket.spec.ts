import { expect, test, type Locator } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import process from "node:process";
import { join } from "node:path";
import { launchBuckyE2eApp } from "./electronApp.js";

test.setTimeout(60_000);

test("confirms remote bucket deletion across wide and narrow windows", async () => {
  const { app, close } = await launchBuckyE2eApp();

  try {
    const page = await app.firstWindow();
    const evidenceDirectory = process.env.BUCKY_UI_EVIDENCE_DIR;
    const evidencePhase = process.env.BUCKY_UI_EVIDENCE_PHASE;
    if (evidenceDirectory) {
      await mkdir(evidenceDirectory, { recursive: true });
    }

    await page.setViewportSize({ width: 1580, height: 1045 });
    const bucket = page.getByRole("button", { name: "Open bucket example-backups" });
    const bucketActions = page.getByRole("button", {
      name: "Actions for bucket example-backups",
    });
    await expect(bucketActions).toBeVisible();
    await bucketActions.focus();
    await page.keyboard.press("Enter");

    const menu = page.getByRole("menu");
    const deleteBucket = menu.getByRole("menuitem", { name: "Delete Bucket" });
    await expect(deleteBucket).toBeVisible();
    await expect(deleteBucket).toHaveAttribute("data-variant", "destructive");
    await deleteBucket.click();

    const dialog = page.getByRole("alertdialog", { name: "Delete Bucket" });
    const confirmation = dialog.getByLabel("Confirmation");
    const cancel = dialog.getByRole("button", { name: "Cancel delete bucket" });
    const confirm = dialog.getByRole("button", { name: "Confirm delete bucket" });
    await expect(dialog).toBeVisible();
    await expect(cancel).toBeFocused();
    await expect(confirm).toBeDisabled();
    await expect(dialog).toContainText("example-backups");
    await expect(dialog).toContainText("object version");
    await expect(dialog).toContainText("delete marker");
    await expect(confirmation).toHaveAttribute("required", "");
    await expect(confirmation).toHaveAttribute("aria-invalid", "false");
    await expect(dialog.getByText("Confirmation does not match.")).toHaveCount(0);
    if (evidenceDirectory && evidencePhase) {
      await page.screenshot({
        animations: "disabled",
        path: join(evidenceDirectory, `${evidencePhase}-wide.png`),
      });
    }

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(bucketActions).toBeFocused();

    await page.setViewportSize({ width: 960, height: 640 });
    await page.getByRole("button", { name: "Toggle Sidebar" }).click();
    const navigation = page.getByRole("dialog", { name: "Navigation" });
    const compactActions = navigation.getByRole("button", {
      name: "Actions for bucket example-backups",
    });
    await expect(compactActions).toBeVisible();
    await compactActions.click();
    const compactDelete = page.getByRole("menuitem", { name: "Delete Bucket" });
    await expect(compactDelete).toBeVisible();
    await expect(compactDelete).toHaveCSS("white-space", "nowrap");
    expect((await compactDelete.boundingBox())?.height).toBeLessThanOrEqual(36);
    await compactDelete.click();
    await expect(dialog).toBeVisible();
    await page.setViewportSize({ width: 560, height: 720 });
    await expectDialogWithinViewport(dialog, 560, 720);
    if (evidenceDirectory && evidencePhase) {
      await page.screenshot({
        animations: "disabled",
        path: join(evidenceDirectory, `${evidencePhase}-narrow.png`),
      });
    }

    await confirmation.fill("example-backups");
    await expect(confirm).toBeEnabled();
    await confirm.click();
    await expect(dialog).toHaveCount(0);
    await expect(bucket).toHaveCount(0);
    await expect(
      page.getByText("Deleted bucket example-backups. Choose a bucket.").first(),
    ).toBeVisible();
    await expect(page.locator("[data-bucket-action-name]:focus")).toHaveCount(1);
  } finally {
    await close();
  }
});

test("keeps a narrow long-name deletion retryable and suppresses repeat submission", async () => {
  const longBucketName = "a".repeat(63);
  const { app, close } = await launchBuckyE2eApp({
    BUCKY_E2E_DELETE_BUCKET_DELAY_MS: "450",
    BUCKY_E2E_DELETE_BUCKET_FAILURE_ONCE: "1",
    BUCKY_E2E_LONG_BUCKET_NAME: "1",
  });

  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 960, height: 640 });
    await page.getByRole("button", { name: "Toggle Sidebar" }).click();
    const navigation = page.getByRole("dialog", { name: "Navigation" });
    await navigation.getByRole("button", { name: `Actions for bucket ${longBucketName}` }).click();
    await page.getByRole("menuitem", { name: "Delete Bucket" }).click();

    const dialog = page.getByRole("alertdialog", { name: "Delete Bucket" });
    const confirmation = dialog.getByLabel("Confirmation");
    await expect(dialog).toContainText(longBucketName);
    await page.setViewportSize({ width: 560, height: 720 });
    await expectDialogWithinViewport(dialog, 560, 720);
    await confirmation.fill(longBucketName);
    await dialog.getByRole("button", { name: "Confirm delete bucket" }).click();

    const pending = dialog.getByRole("button", { name: "Deleting bucket" });
    await expect(pending).toBeDisabled();
    await expect(pending).toContainText("Deleting Bucket");
    await expect(dialog.getByRole("button", { name: "Cancel delete bucket" })).toBeDisabled();
    await expect(confirmation).toBeDisabled();
    await dialog.locator("form").evaluate((form) => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });

    const failure = dialog.getByRole("alert", { name: "Action failed" });
    await expect(failure).toContainText("BucketNotEmpty");
    await expect(failure).toContainText("object versions");
    await expect(confirmation).toHaveValue(longBucketName);
    await expectDialogWithinViewport(dialog, 560, 720);
    await dialog.getByRole("button", { name: "Retry delete bucket" }).click();

    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("button", { name: `Open bucket ${longBucketName}` })).toHaveCount(
      0,
    );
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
