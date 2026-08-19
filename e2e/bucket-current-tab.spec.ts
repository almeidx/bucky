import { expect, test } from "@playwright/test";
import { launchBuckyE2eApp } from "./electronApp.js";

test.setTimeout(60_000);

test("opens the current bucket from the palette and narrow Navigation with keyboard focus continuity", async () => {
  const { app, close } = await launchBuckyE2eApp();

  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 1280, height: 800 });
    const manifest = page.locator(".object-table").getByText("manifest.json").first();
    const manifestRow = page.locator("tr[data-object-row]", { hasText: "manifest.json" });
    const bucket = page.getByRole("button", { name: "Open bucket example-backups" });
    await expect(manifest).toBeVisible();
    await expect(bucket).toHaveAttribute("aria-current", "page");

    await manifest.click();
    await expect(manifestRow).toHaveAttribute("aria-selected", "true");
    await bucket.focus();
    await page.keyboard.press("Control+K");
    const palette = page.getByRole("dialog", { name: "Command palette" });
    await palette.getByRole("combobox", { name: "Command palette" }).fill("example-backups");
    const currentBucket = palette.getByRole("option", {
      name: "Open Bucket: example-backups",
    });
    await expect(currentBucket).toHaveAttribute("aria-current", "true");
    await expect(currentBucket).toHaveAttribute("data-checked", "true");
    await expect(currentBucket).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Enter");

    await expect(palette).toHaveCount(0);
    await expect(manifestRow).toHaveAttribute("aria-selected", "false");
    await expect(manifest).toBeVisible();
    await expect(bucket).toBeFocused();

    await page.setViewportSize({ width: 960, height: 640 });
    const sidebarTrigger = page.locator("[data-slot='sidebar-trigger']");
    await sidebarTrigger.click();
    const navigation = page.getByRole("dialog", { name: "Navigation" });
    const overlayBucket = navigation.getByRole("button", {
      name: "Open bucket example-backups",
    });
    await overlayBucket.focus();
    await page.keyboard.press("Shift+F10");
    const menu = page.getByRole("menu", { name: "Bucket actions for example-backups" });
    const openBucket = menu.getByRole("menuitem", { name: "Open Bucket" });
    await expect(menu).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(openBucket).toBeFocused();
    await page.keyboard.press("Enter");

    await expect(menu).toHaveCount(0);
    await expect(navigation).toHaveCount(0);
    await expect(sidebarTrigger).toBeFocused();
    await expect(manifest).toBeVisible();
  } finally {
    await close();
  }
});
