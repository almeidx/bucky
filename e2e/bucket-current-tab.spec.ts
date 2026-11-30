import { expect } from "@playwright/test";
import { e2eBucket, e2eManifestKey } from "../src/preload/e2eMockFixtures.js";
import { test } from "./launch.js";

test("opens the current bucket from the palette and narrow Navigation with keyboard focus continuity", async ({
	launchBucky,
}) => {
	const { page } = await launchBucky();
	await page.setViewportSize({ width: 1280, height: 800 });
	const manifest = page.locator(".object-table").getByText(e2eManifestKey).first();
	const manifestRow = page.locator("tr[data-object-row]", { hasText: e2eManifestKey });
	const bucket = page.getByRole("button", { name: `Open bucket ${e2eBucket}` });
	await expect(manifest).toBeVisible();
	await expect(bucket).toHaveAttribute("aria-current", "page");

	await manifest.click();
	await expect(manifestRow).toHaveAttribute("aria-selected", "true");
	await bucket.focus();
	await page.keyboard.press("Control+K");
	const palette = page.getByRole("dialog", { name: "Command palette" });
	await palette.getByRole("combobox", { name: "Command palette" }).fill(e2eBucket);
	const currentBucket = palette.getByRole("option", {
		name: `Open Bucket: ${e2eBucket}`,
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
		name: `Open bucket ${e2eBucket}`,
	});
	await overlayBucket.focus();
	await page.keyboard.press("Shift+F10");
	const menu = page.getByRole("menu", { name: `Bucket actions for ${e2eBucket}` });
	const openBucket = menu.getByRole("menuitem", { name: "Open Bucket" });
	await expect(menu).toBeFocused();
	await page.keyboard.press("ArrowDown");
	await expect(openBucket).toBeFocused();
	await page.keyboard.press("Enter");

	await expect(menu).toHaveCount(0);
	await expect(navigation).toHaveCount(0);
	await expect(sidebarTrigger).toBeFocused();
	await expect(manifest).toBeVisible();
});
