import { expect, type Page } from "@playwright/test";
import { e2eManifestKey, e2eSecondBucket } from "../src/preload/e2eMockFixtures.js";
import { test } from "./launch.js";

test("opens duplicate bucket roots in new tabs from keyboard and middle click", async ({ launchBucky }) => {
	const { page } = await launchBucky({
		BUCKY_E2E_RESTORE_DELAY_MS: "1000",
	});
	await page.setViewportSize({ width: 960, height: 640 });
	await expect(page.getByText(e2eManifestKey).first()).toBeVisible();

	const sidebarTrigger = page.locator("[data-slot='sidebar-trigger']");
	await sidebarTrigger.click();
	const navigation = page.getByRole("dialog", { name: "Navigation" });
	const bucket = navigation.getByRole("button", {
		name: `Open bucket ${e2eSecondBucket}`,
	});
	await expect(bucket).toHaveAttribute("aria-keyshortcuts", "Shift+F10");
	await bucket.focus();
	await page.keyboard.press("Shift+F10");
	const menu = page.getByRole("menu", { name: `Bucket actions for ${e2eSecondBucket}` });
	await expect(menu).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(bucket).toBeFocused();

	await page.keyboard.press("Shift+F10");
	const openNewTab = menu.getByRole("menuitem", { name: "Open in New Tab" });
	await openNewTab.focus();
	await page.keyboard.press("Enter");

	await expect(menu).toHaveCount(0);
	await expect(navigation).toHaveCount(0);
	await expect(sidebarTrigger).toBeFocused();
	const firstBucketTab = page.getByRole("tab", {
		name: `Activate tab s3://${e2eSecondBucket}/`,
	});
	await expect(firstBucketTab).toHaveAttribute("aria-selected", "true");
	await expect(firstBucketTab).toBeInViewport();
	await expect(page.getByLabel("Browser status")).toContainText("Loading prefix.");
	await expect(page.getByText(e2eManifestKey)).toHaveCount(0);
	await expect(page.getByText(e2eManifestKey).first()).toBeVisible();
	await expectActiveBucketPersisted(page, e2eSecondBucket, 1);

	await sidebarTrigger.click();
	const duplicateBucket = page
		.getByRole("dialog", { name: "Navigation" })
		.getByRole("button", { name: `Open bucket ${e2eSecondBucket}` });
	await duplicateBucket.click({ button: "middle" });

	await expect(page.getByRole("dialog", { name: "Navigation" })).toHaveCount(0);
	await expect(sidebarTrigger).toBeFocused();
	const duplicateTab = page.getByRole("tab", {
		name: `Activate tab s3://${e2eSecondBucket}/ (2)`,
	});
	await expect(duplicateTab).toHaveAttribute("aria-selected", "true");
	await expect(duplicateTab).toBeInViewport();
	await expect(page.getByText(e2eManifestKey).first()).toBeVisible();
	await expectActiveBucketPersisted(page, e2eSecondBucket, 2);
});

test("clears a bucket menu and preserves shortcut focus across the sidebar breakpoint", async ({ launchBucky }) => {
	const { page } = await launchBucky();
	await page.setViewportSize({ width: 1580, height: 1045 });
	const bucket = page.getByRole("button", { name: `Open bucket ${e2eSecondBucket}` });
	await expect(bucket).toBeVisible();
	await bucket.focus();
	await page.keyboard.press("Shift+F10");
	await expect(page.getByRole("menu", { name: `Bucket actions for ${e2eSecondBucket}` })).toBeFocused();

	await page.setViewportSize({ width: 960, height: 640 });

	await expect(page.getByRole("menu", { name: `Bucket actions for ${e2eSecondBucket}` })).toHaveCount(0);
	const sidebarTrigger = page.locator("[data-slot='sidebar-trigger']");
	await expect(sidebarTrigger).toBeFocused();
	await page.keyboard.press("Control+L");
	await expect(page.getByRole("textbox", { name: "Path or S3 URI" })).toBeFocused();
});

async function expectActiveBucketPersisted(page: Page, bucket: string, expectedBucketTabCount: number): Promise<void> {
	await expect
		.poll(() =>
			page.evaluate(async (expectedBucket) => {
				const snapshot = await window.bucky.snapshot();
				const activeTab = snapshot.state.tabs.find((tab) => tab.id === snapshot.state.activeTabId);
				const bucketTabs = snapshot.state.tabs.filter((tab) => tab.bucket === expectedBucket && tab.prefix === "");
				return {
					activeBucket: activeTab?.bucket,
					activeLoaded: activeTab?.loaded,
					activePrefix: activeTab?.prefix,
					bucketTabCount: bucketTabs.length,
					distinctIds: new Set(bucketTabs.map((tab) => tab.id)).size,
				};
			}, bucket),
		)
		.toEqual({
			activeBucket: bucket,
			activeLoaded: true,
			activePrefix: "",
			bucketTabCount: expectedBucketTabCount,
			distinctIds: expectedBucketTabCount,
		});
}
