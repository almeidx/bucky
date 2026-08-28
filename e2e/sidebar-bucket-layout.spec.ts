import { expect, test, type Locator, type Page } from "@playwright/test";
import { launchBuckyE2eApp } from "./electronApp.js";

test("keeps long bucket names clear of compact health and action controls", async () => {
  const longBucket = "a".repeat(63);
  const { app, close } = await launchBuckyE2eApp({ BUCKY_E2E_LONG_BUCKET_NAME: "1" });

  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 1101, height: 720 });
    await expect(page).toHaveTitle("Bucky");
    await expectBucketRowLayout(
      page,
      page.locator("[data-workspace-sidebar-surface='docked']"),
      longBucket,
    );

    await page.setViewportSize({ width: 960, height: 720 });
    await page.locator("[data-slot='sidebar-trigger']").click();
    await expectBucketRowLayout(page, page.getByRole("dialog", { name: "Navigation" }), longBucket);
  } finally {
    await close();
  }
});

async function expectBucketRowLayout(page: Page, scope: Locator, bucket: string): Promise<void> {
  const button = scope.getByRole("button", { name: `Open bucket ${bucket}` });
  const item = button.locator("..");
  await expect(button).toBeVisible();
  await expect(item.getByLabel("Bucket status: verified")).toBeVisible();
  await expect(item.getByRole("button", { name: `Actions for bucket ${bucket}` })).toBeVisible();

  const metrics = await item.evaluate((element, bucketName) => {
    const label = element.querySelector<HTMLElement>(`[data-bucket-label="${bucketName}"]`)!;
    const action = element.querySelector<HTMLElement>(`[data-bucket-action-name="${bucketName}"]`)!;
    const status = element.querySelector<HTMLElement>("[data-bucket-status]")!;
    const labelBox = label.getBoundingClientRect();
    const actionBox = action.getBoundingClientRect();
    const statusBox = status.getBoundingClientRect();
    return {
      actionLeft: actionBox.left,
      actionRight: actionBox.right,
      itemClientWidth: element.clientWidth,
      itemScrollWidth: element.scrollWidth,
      labelClientWidth: label.clientWidth,
      labelRight: labelBox.right,
      labelScrollWidth: label.scrollWidth,
      statusLeft: statusBox.left,
      statusWidth: statusBox.width,
    };
  }, bucket);

  expect(metrics.labelScrollWidth).toBeGreaterThan(metrics.labelClientWidth);
  expect(metrics.labelRight).toBeLessThanOrEqual(metrics.actionLeft + 1);
  expect(metrics.actionRight).toBeLessThanOrEqual(metrics.statusLeft + 1);
  expect(metrics.statusWidth).toBeLessThanOrEqual(20);
  expect(metrics.itemScrollWidth).toBeLessThanOrEqual(metrics.itemClientWidth + 1);
  await expect(item.getByText("verified", { exact: true })).toHaveClass(/sr-only/u);
}
