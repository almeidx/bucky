import { expect, test, type Locator, type Page } from "@playwright/test";
import { launchBuckyE2eApp } from "./electronApp.js";

test.setTimeout(60_000);

test("polishes manual bucket entry across wide and narrow desktop flows", async () => {
  const { app, close } = await launchBuckyE2eApp();

  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 1580, height: 1045 });
    await expect(page.getByText("manifest.json").first()).toBeVisible();

    const wideBucketActions = page.getByRole("button", { name: "Bucket actions" });
    await expectBucketActionMenuRows(page, wideBucketActions);
    let dialog = await openManualBucketDialog(page, wideBucketActions);
    const bucketInput = dialog.getByLabel("Bucket name");
    await expect(bucketInput).toBeFocused();
    await expect(bucketInput).toHaveAccessibleDescription(
      "Enter a bucket name or s3://bucket/path; only the bucket is pinned.",
    );

    await bucketInput.fill("https://reports/archive");
    await bucketInput.press("Tab");
    await expect(bucketInput).toHaveAttribute("aria-invalid", "true");
    await expect(dialog.getByText("Use a bucket name or an s3:// URI.")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Save manual bucket" })).toBeDisabled();
    await expect(
      dialog.getByRole("button", { name: "Save and open manual bucket" }),
    ).toBeDisabled();

    await bucketInput.fill("reports");
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(wideBucketActions).toBeFocused();

    dialog = await openManualBucketDialog(page, wideBucketActions);
    await page.setViewportSize({ width: 960, height: 640 });
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    const sidebarTrigger = page.getByRole("button", { name: "Toggle Sidebar" });
    await expect(sidebarTrigger).toBeFocused();

    await sidebarTrigger.click();
    const navigation = page.getByRole("dialog", { name: "Navigation" });
    await expect(navigation).toBeVisible();
    const narrowBucketActions = navigation.getByRole("button", { name: "Bucket actions" });
    await expectBucketActionMenuRows(page, narrowBucketActions);
    dialog = await openManualBucketDialog(page, narrowBucketActions);
    await expect(navigation).toHaveCount(0);
    await dialog.getByLabel("Bucket name").fill("s3://reports/archive/2026.csv");

    await page.setViewportSize({ width: 560, height: 760 });
    const actionGroup = dialog.getByRole("group", { name: "Save manual bucket options" });
    await expect
      .poll(async () => compactActionMetrics(dialog, actionGroup))
      .toMatchObject({ balanced: true, contained: true, fillsDialog: true });

    await dialog.getByRole("button", { name: "Save and open manual bucket" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("tab", { name: "Activate tab s3://reports/" })).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.getAttribute("aria-label")))
      .toBe("Object list");

    await page.setViewportSize({ width: 960, height: 640 });
    await sidebarTrigger.click();
    await expect(navigation).toBeVisible();
    dialog = await openManualBucketDialog(
      page,
      navigation.getByRole("button", { name: "Bucket actions" }),
    );
    await expect(navigation).toHaveCount(0);
    await dialog.getByLabel("Bucket name").fill("logs");
    await dialog.getByRole("button", { name: "Save manual bucket" }).click();

    await expect(dialog).toHaveCount(0);
    await expect(page.getByText("Pinned bucket logs for this connection.")).toBeVisible();
    await expect(sidebarTrigger).toBeFocused();
    await sidebarTrigger.click();
    await expect(navigation.getByLabel("Open bucket logs")).toBeVisible();
    await navigation.getByRole("button", { name: "Close navigation" }).click();
    await expect(sidebarTrigger).toBeFocused();

    const pathInput = page.getByRole("textbox", { name: "Path or S3 URI" });
    await pathInput.focus();
    await page.keyboard.press("Control+K");
    await page.getByRole("combobox", { name: "Command palette" }).fill("manual");
    await page.getByRole("option", { name: "Add Manual Bucket" }).click();
    dialog = page.getByRole("dialog", { name: "Manual Bucket" });
    await dialog.getByRole("button", { name: "Cancel" }).click();
    expect(
      await page.evaluate(() => ({
        ariaLabel: document.activeElement?.getAttribute("aria-label"),
        id: document.activeElement?.id,
        tag: document.activeElement?.tagName,
      })),
    ).toEqual({ ariaLabel: "Path or S3 URI", id: "workspace-path", tag: "INPUT" });

    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).toBe("BODY");
    await page.keyboard.press("Control+K");
    await page.getByRole("combobox", { name: "Command palette" }).fill("manual");
    await page.getByRole("option", { name: "Add Manual Bucket" }).click();
    await page.keyboard.press("Escape");
    await expect(sidebarTrigger).toBeFocused();
  } finally {
    await close();
  }
});

async function openManualBucketDialog(page: Page, opener: Locator): Promise<Locator> {
  await opener.click();
  await page.getByRole("menuitem", { name: "Add manual bucket" }).click();
  const dialog = page.getByRole("dialog", { name: "Manual Bucket" });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function expectBucketActionMenuRows(page: Page, opener: Locator): Promise<void> {
  await opener.click();
  const menu = page.getByRole("menu", { name: "Bucket actions" });
  const addManualBucket = menu.getByRole("menuitem", { name: "Add manual bucket" });
  await expect(addManualBucket).toBeVisible();
  await expect
    .poll(() =>
      addManualBucket.evaluate((element) => ({
        compact: element.getBoundingClientRect().height <= 32,
        oneLine: element.scrollWidth <= element.clientWidth + 1,
      })),
    )
    .toMatchObject({ compact: true, oneLine: true });
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
}

async function compactActionMetrics(
  dialog: Locator,
  group: Locator,
): Promise<{ balanced: boolean; contained: boolean; fillsDialog: boolean }> {
  const dialogBox = await dialog.boundingBox();
  const groupBox = await group.boundingBox();
  const buttons = await group.getByRole("button").all();
  const buttonBoxes = await Promise.all(buttons.map((button) => button.boundingBox()));
  const widths = buttonBoxes.flatMap((box) => (box ? [box.width] : []));
  const client = await group.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  return {
    balanced: widths.length === 2 && Math.abs(widths[0]! - widths[1]!) <= 4,
    contained: client.scrollWidth <= client.clientWidth + 1,
    fillsDialog: Boolean(dialogBox && groupBox && groupBox.width >= dialogBox.width - 34),
  };
}
