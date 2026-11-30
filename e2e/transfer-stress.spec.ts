import { expect } from "@playwright/test";
import { e2eManifestKey } from "../src/preload/e2eMockFixtures.js";
import { test } from "./launch.js";
import { expectNoHorizontalOverflow } from "./workspace.js";

test("keeps dense transfer activity bounded and reachable in a compact workspace", async ({ launchBucky }) => {
	const { page } = await launchBucky({ BUCKY_E2E_TRANSFER_STRESS: "1" });
	await expect(page).toHaveTitle("Bucky");
	await expect(page.getByText(e2eManifestKey).first()).toBeVisible();

	const drawer = page.getByRole("region", { name: "Activity" });
	for (const width of [960, 1280, 1360, 1580]) {
		await page.setViewportSize({ width, height: 640 });
		await expect(page.locator(".content-grid")).toHaveCSS("flex-direction", width < 1528 ? "column" : "row");
		const drawerBox = await drawer.boundingBox();
		expect(drawerBox?.height).toBeLessThanOrEqual(145);
		const browserBox = await page.locator(".browser-panel").boundingBox();
		expect(browserBox?.height).toBeGreaterThan(140);
		const activeViewportBox = await drawer.locator("[data-slot='scroll-area-viewport']:visible").boundingBox();
		const firstActivitySummaryBox = await drawer.getByText("2 downloads are still running.").boundingBox();
		expect(firstActivitySummaryBox?.y ?? 0).toBeGreaterThanOrEqual((activeViewportBox?.y ?? 0) - 1);
		expect(firstActivitySummaryBox?.y ?? Number.POSITIVE_INFINITY).toBeLessThan(
			activeViewportBox ? activeViewportBox.y + activeViewportBox.height : 0,
		);
		for (const surface of [
			drawer,
			drawer.locator(":scope > [data-slot='card-header']"),
			drawer.locator("[data-slot='scroll-area-viewport']:visible"),
		]) {
			await expectNoHorizontalOverflow(surface);
		}
	}
	await expect(drawer.getByText(/long-unbroken-segment/u)).toBeAttached();
	await page.setViewportSize({ width: 1580, height: 1045 });
	const tallDrawerBox = await drawer.boundingBox();
	expect(tallDrawerBox?.height).toBeLessThanOrEqual(384);
	await expect(page.getByRole("grid", { name: "Object list" })).toBeVisible();
	const diagnosticsBox = await page.getByRole("button", { name: "Open diagnostics" }).boundingBox();
	const wideDrawerBox = await drawer.boundingBox();
	expect(diagnosticsBox ? diagnosticsBox.y + diagnosticsBox.height : Number.POSITIVE_INFINITY).toBeLessThan(
		wideDrawerBox?.y ?? 0,
	);
	const activityTabs = drawer.getByRole("tablist", { name: "Activity views" });
	const activeTab = activityTabs.getByRole("tab", { name: /Active/u });
	const historyTab = activityTabs.getByRole("tab", { name: /History/u });
	await expect(activeTab).toContainText("6");
	await expect(historyTab).toContainText("10");

	const activeViewport = drawer.locator("[data-slot='scroll-area-viewport']:visible");
	const activeMetrics = await activeViewport.evaluate((element) => ({
		clientHeight: element.clientHeight,
		scrollHeight: element.scrollHeight,
	}));
	expect(activeMetrics.clientHeight).toBeLessThanOrEqual(320);
	expect(activeMetrics.scrollHeight).toBeGreaterThan(activeMetrics.clientHeight);

	await historyTab.click();
	const lastTransfer = drawer.getByText("history/last-succeeded-12.bin");
	await lastTransfer.scrollIntoViewIfNeeded();
	await expect(lastTransfer).toBeVisible();

	const historyViewport = drawer.locator("[data-slot='scroll-area-viewport']:visible");
	const historyMetrics = await historyViewport.evaluate((element) => ({
		clientHeight: element.clientHeight,
		scrollHeight: element.scrollHeight,
	}));
	expect(historyMetrics.clientHeight).toBeLessThanOrEqual(320);
	expect(historyMetrics.scrollHeight).toBeGreaterThan(historyMetrics.clientHeight);
	await expect(page.getByRole("grid", { name: "Object list" })).toBeVisible();
});

test("virtualizes 1,200 transfers and exposes the final retry after scrolling", async ({ launchBucky }) => {
	const { page } = await launchBucky({ BUCKY_E2E_TRANSFER_STRESS: "large" });
	await page.setViewportSize({ width: 1280, height: 900 });
	await expect(page.getByText(e2eManifestKey).first()).toBeVisible();
	const drawer = page.getByRole("region", { name: "Activity" });
	await expect(drawer.getByRole("tab", { name: /Active/u })).toHaveAttribute("aria-selected", "true");
	const panel = drawer.getByRole("tabpanel", { name: /Active/u });
	const rows = panel.locator("[data-activity-index]");
	await expect.poll(() => rows.count()).toBeGreaterThan(0);
	expect(await rows.count()).toBeLessThanOrEqual(20);
	const viewport = panel.locator("[data-slot='scroll-area-viewport']");
	await viewport.evaluate((element) => {
		element.scrollTop = element.scrollHeight;
	});
	await expect(drawer.getByText("large/transfer-1200.bin")).toBeVisible();
	expect(await rows.count()).toBeLessThanOrEqual(20);
	const lastRow = drawer.locator("[data-activity-index]").filter({ hasText: "large/transfer-1200.bin" });
	await expect(lastRow.getByRole("button", { name: /Retry/u })).toBeEnabled();
	await lastRow.getByRole("button", { name: /Retry/u }).focus();
	await expect(lastRow.getByRole("button", { name: /Retry/u })).toBeFocused();
});
