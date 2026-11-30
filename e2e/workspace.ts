import { expect, type Locator, type Page } from "@playwright/test";
import { e2eManifestKey } from "../src/preload/e2eMockFixtures.js";

export function inspectorPanel(page: Page): Locator {
	return page.locator("aside.inspector");
}

export function manifestRow(page: Page): Locator {
	return page.locator(".object-table").getByText(e2eManifestKey).first();
}

export async function visibleBox(locator: Locator, name: string) {
	await expect(locator, `${name} should be visible`).toBeVisible();
	const box = await locator.boundingBox();
	if (!box) {
		throw new Error(`${name} should have a layout box.`);
	}
	return box;
}

export async function expectNoHorizontalOverflow(locator: Locator): Promise<void> {
	const metrics = await locator.evaluate((element) => ({
		clientWidth: element.clientWidth,
		scrollWidth: element.scrollWidth,
	}));
	expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
}

export async function expectNoOverflow(locator: Locator): Promise<void> {
	const metrics = await locator.evaluate((element) => ({
		clientHeight: element.clientHeight,
		clientWidth: element.clientWidth,
		scrollHeight: element.scrollHeight,
		scrollWidth: element.scrollWidth,
	}));
	expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
	expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight + 1);
}

export async function expectDialogWithinViewport(dialog: Locator, width: number, height: number): Promise<void> {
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
