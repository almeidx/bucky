import { expect, test, type Page } from "@playwright/test";
import { launchBuckyE2eApp } from "./electronApp.js";

test.setTimeout(120_000);

test("switches connections from the palette and narrow Navigation without losing focus", async () => {
  const { app, close } = await launchBuckyE2eApp();

  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.getByText("manifest.json").first()).toBeVisible();
    await createArchiveConnection(page);

    const objectList = page.getByLabel("Object list");
    await objectList.focus();
    await page.keyboard.press("Control+K");
    let palette = page.getByRole("dialog", { name: "Command palette" });
    await expect(palette.getByRole("button", { name: "Close dialog" })).toBeVisible();
    const currentConnection = palette.getByRole("option", { name: "AWS" });
    await expect(currentConnection).toHaveAttribute("aria-current", "true");
    await expect(currentConnection).toHaveAttribute("data-checked", "true");
    await expect(currentConnection).toHaveAccessibleDescription("AWS S3 · us-east-1 · AKIA...E2E");
    await currentConnection.click();

    await expect(palette).toHaveCount(0);
    await expect(page.getByText("manifest.json").first()).toBeVisible();
    await expect(objectList).toBeFocused();

    await page.keyboard.press("Control+K");
    palette = page.getByRole("dialog", { name: "Command palette" });
    const paletteInput = palette.getByRole("combobox", { name: "Command palette" });
    await paletteInput.fill("eu-west-1");
    const archiveConnection = palette.getByRole("option", { name: "Archive account" });
    await expect(archiveConnection).toHaveAccessibleDescription(
      "MinIO / custom · eu-west-1 · ARCH...TEST",
    );
    await page.keyboard.press("Enter");

    await expect(palette).toHaveCount(0);
    await expect(
      page.getByText("Choose a bucket from Navigation to browse its objects."),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Select connection Archive account" }),
    ).toHaveAttribute("aria-current", "page");
    await expect(objectList).toBeFocused();

    await page.setViewportSize({ width: 960, height: 720 });
    const sidebarTrigger = page.locator("[data-slot='sidebar-trigger']");
    await sidebarTrigger.click();
    const navigation = page.getByRole("dialog", { name: "Navigation" });
    await expect(navigation).toBeVisible();
    await expect(
      navigation.getByRole("button", { name: "Select connection Archive account" }),
    ).toHaveAttribute("aria-current", "page");

    const awsConnection = navigation.getByRole("button", { name: "Select connection AWS" });
    await awsConnection.focus();
    await page.keyboard.press("Space");
    await expect(navigation).toBeVisible();
    await expect(awsConnection).toHaveAttribute("aria-current", "page");
    const bucket = navigation.getByRole("button", { name: "Open bucket example-backups" });
    await expect(bucket).toBeVisible();
    await bucket.click();

    await expect(navigation).toHaveCount(0);
    await expect(sidebarTrigger).toBeFocused();
    await expect(page.getByText("manifest.json").first()).toBeVisible();
  } finally {
    await close();
  }
});

async function createArchiveConnection(page: Page): Promise<void> {
  await page.getByRole("button", { name: "New connection" }).click();
  const dialog = page.getByRole("dialog", { name: "New Connection" });
  await dialog.getByLabel("Display name").fill("Archive account");
  await dialog.getByLabel("Provider").selectOption("minio");
  await dialog.getByLabel("Endpoint URL").fill("https://objects.example.test");
  await dialog.getByLabel("Region").fill("eu-west-1");
  await dialog.getByLabel("Access key ID").fill("ARCHIVEKEYTEST");
  await dialog.getByRole("textbox", { name: "Secret access key" }).fill("secret");
  await dialog.getByRole("button", { name: "Save connection" }).click();
  await expect(
    page.getByRole("button", { name: "Select connection Archive account" }),
  ).toBeVisible();
}
