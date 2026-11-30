import { expect, type Locator, type Page } from "@playwright/test";
import { e2eBucket, e2eConnectionName, e2eManifestKey, e2eTimestamp } from "../src/preload/e2eMockFixtures.js";
import { inspectorPanel, manifestRow } from "./workspace.js";

export async function exerciseOverlayScenario(page: Page): Promise<void> {
	const inspector = inspectorPanel(page);
	const manifestObjectRow = manifestRow(page);
	const previewDialog = page.getByRole("dialog", { name: e2eManifestKey });

	await page.keyboard.press("Control+I");
	await expect(inspector).toHaveCount(0);
	await page.keyboard.press("Space");
	await expect(inspector).toHaveCount(0);
	await expect(previewDialog.locator(".preview-text")).toContainText('"status": "ok"');
	await page.keyboard.press("Control+F");
	const previewFind = previewDialog.getByRole("textbox", { name: "Find in preview" });
	await expect(previewFind).toBeFocused();
	await previewFind.fill("status");
	await expect(previewDialog.getByText("1 of 1")).toBeVisible();
	await expect(previewDialog.locator(".preview-find-match")).toContainText("status");
	await expect(previewDialog.locator(".preview-find-match")).toHaveAttribute("aria-current", "true");
	await expectPreviewPopoverLayout(previewDialog);
	await page.keyboard.press("Escape");
	await expect(previewDialog).toHaveCount(0);
	await expect(page.getByLabel("Object list")).toBeFocused();

	const viewport = page.viewportSize();
	if (!viewport) {
		throw new Error("Expected a configured viewport for the context-menu scenario.");
	}
	await manifestObjectRow.dispatchEvent("contextmenu", {
		bubbles: true,
		button: 2,
		cancelable: true,
		clientX: viewport.width - 1,
		clientY: viewport.height - 1,
	});
	const selectionMenu = page.getByRole("menu", { name: "Selection actions" });
	await expect(selectionMenu).toBeVisible();
	await expectContextMenuInsideViewport(page);
	const selectionMenuContent = page.locator('[data-slot="context-menu-content"]:visible');
	await expect(selectionMenuContent).toBeVisible();
	await expectNoOverflow(selectionMenuContent);
	await selectionMenu.getByRole("menuitem", { name: "Preview" }).click();
	await expect(previewDialog.locator(".preview-text")).toContainText('"status": "ok"');
	await previewDialog.getByRole("button", { name: "Close preview" }).click();
	await expect(previewDialog).toHaveCount(0);
	await expect(page.getByLabel("Object list")).toBeFocused();

	await page.getByLabel("Open diagnostics").click();
	const diagnostics = page.getByRole("dialog", { name: "Diagnostics" });
	await expect(diagnostics).toBeVisible();
	await expect(diagnostics.getByRole("switch", { name: "Verbose logging" })).toBeFocused();
	await expect(diagnostics.getByText("List prefix", { exact: true })).toBeVisible();
	await expect(diagnostics.getByText("The provider denied list prefix.")).toBeVisible();
	await expect(diagnostics.locator("time")).toHaveAttribute("datetime", e2eTimestamp);
	await expect(diagnostics.getByText(e2eBucket, { exact: true })).toHaveCount(0);
	const details = diagnostics.getByRole("button", { name: /Toggle details for List prefix at/u });
	await details.click();
	await expect(details).toHaveAttribute("aria-expanded", "true");
	await expect(diagnostics.getByText(e2eConnectionName, { exact: true })).toBeVisible();
	await expect(diagnostics.getByText(e2eBucket, { exact: true })).toBeVisible();
	await expect(diagnostics.getByText("https://s3.amazonaws.com")).toBeVisible();
	await expect(diagnostics.getByText("us-east-1")).toBeVisible();
	const statusDetail = diagnostics
		.getByText("HTTP status", { exact: true })
		.locator("xpath=ancestor::*[@data-slot='item'][1]");
	await expect(statusDetail).toContainText("403");
	await expect(diagnostics.getByText("REQ-E2E-LIST")).toBeVisible();
	const durationDetail = diagnostics
		.getByText("Duration", { exact: true })
		.locator("xpath=ancestor::*[@data-slot='item'][1]");
	const retriesDetail = diagnostics
		.getByText("Retries", { exact: true })
		.locator("xpath=ancestor::*[@data-slot='item'][1]");
	await expect(durationDetail).toContainText("18 ms");
	await expect(retriesDetail).toContainText("1");
	await expect(diagnostics.locator("pre")).toContainText("X-Amz-Signature");
	await expect(diagnostics.locator("pre")).toContainText("[REDACTED]");
	await expect(diagnostics.locator("pre")).not.toContainText("RAW_E2E_SECRET");
	await expect(diagnostics).toBeVisible();
	await expectNoOverflow(diagnostics);
	await page.setViewportSize({ width: 960, height: 640 });
	await expect(diagnostics).toBeVisible();
	await expectNoOverflow(diagnostics);
	await page.setViewportSize({ width: 1580, height: 1045 });
	await diagnostics.getByRole("switch", { name: "Verbose logging" }).click();
	await expect(diagnostics.getByText("File logging includes debug details.")).toBeVisible();
	await diagnostics.getByRole("button", { name: "Close" }).click();
	await expect(diagnostics).toHaveCount(0);
	await expect(page.getByLabel("Open diagnostics")).toBeFocused();
}

const VIEWPORT_EDGE_EPSILON = 2;

async function expectContextMenuInsideViewport(page: Page): Promise<void> {
	const menu = page.getByRole("menu", { name: "Selection actions" });
	await expect(menu).toBeVisible();
	const viewport = page.viewportSize();
	if (!viewport) {
		throw new Error("Expected a configured viewport for the context-menu scenario.");
	}
	// The menu is measurable at the viewport origin for a frame before Floating UI
	// positions it (Base UI parks unpositioned popups there), so poll until the
	// bounds settle inside the viewport instead of sampling a single frame.
	await expect(async () => {
		const bounds = await menu.boundingBox();
		if (!bounds) {
			throw new Error("Expected a visible context menu inside a configured viewport.");
		}
		expect(bounds.x).toBeGreaterThanOrEqual(-VIEWPORT_EDGE_EPSILON);
		expect(bounds.y).toBeGreaterThanOrEqual(-VIEWPORT_EDGE_EPSILON);
		expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width + VIEWPORT_EDGE_EPSILON);
		expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height + VIEWPORT_EDGE_EPSILON);
	}).toPass();
}

async function expectPreviewPopoverLayout(popover: Locator): Promise<void> {
	await expect(popover).toBeVisible();
	const metrics = await popover.evaluate((element) => {
		const header = element.querySelector("[data-slot='dialog-header']");
		const body = element.querySelector("[data-preview-body]");
		const find = element.querySelector("#preview-find-input")?.closest("[data-slot='input-group']");
		const close = element.querySelector("button[aria-label='Close preview']");
		const title = element.querySelector("[data-slot='dialog-title']");
		if (
			!(header instanceof HTMLElement) ||
			!(body instanceof HTMLElement) ||
			!(find instanceof HTMLElement) ||
			!(close instanceof HTMLElement) ||
			!(title instanceof HTMLElement)
		) {
			throw new Error("Preview dialog should expose its stock header, find field, title, body, and close action.");
		}
		const popoverRect = element.getBoundingClientRect();
		const closeRect = close.getBoundingClientRect();
		return {
			bodyClientWidth: body.clientWidth,
			bodyScrollWidth: body.scrollWidth,
			bodyTop: body.getBoundingClientRect().top,
			closeBottom: closeRect.bottom,
			closeRightGap: popoverRect.right - closeRect.right,
			closeTopGap: closeRect.top - popoverRect.top,
			findTopGap: find.getBoundingClientRect().top - title.getBoundingClientRect().bottom,
			headerBottom: header.getBoundingClientRect().bottom,
			headerTop: header.getBoundingClientRect().top,
			popoverClientHeight: element.clientHeight,
			popoverClientWidth: element.clientWidth,
			popoverScrollWidth: element.scrollWidth,
			resolvedFooterCount: element.querySelectorAll("[data-slot='dialog-footer']").length,
			titleClientWidth: title.clientWidth,
			titleScrollWidth: title.scrollWidth,
			viewportHeight: window.innerHeight,
			viewportWidth: window.innerWidth,
		};
	});

	expect(metrics.popoverClientWidth).toBeLessThanOrEqual(metrics.viewportWidth - 60);
	expect(metrics.popoverClientHeight).toBeLessThanOrEqual(metrics.viewportHeight - 60);
	expect(metrics.popoverScrollWidth).toBeLessThanOrEqual(metrics.popoverClientWidth + 1);
	expect(metrics.bodyScrollWidth).toBeLessThanOrEqual(metrics.bodyClientWidth + 1);
	// Header and body must stack, while the singular close action remains in the reserved corner.
	expect(metrics.bodyTop).toBeGreaterThanOrEqual(metrics.headerBottom - 1);
	expect(metrics.closeBottom).toBeLessThanOrEqual(metrics.headerBottom + 1);
	expect(metrics.closeTopGap).toBeGreaterThanOrEqual(0);
	expect(metrics.closeRightGap).toBeGreaterThanOrEqual(0);
	expect(metrics.findTopGap).toBeGreaterThanOrEqual(0);
	expect(metrics.headerTop).toBeGreaterThanOrEqual(0);
	expect(metrics.resolvedFooterCount).toBe(0);
	expect(metrics.titleScrollWidth).toBeLessThanOrEqual(metrics.titleClientWidth + 1);
}

async function expectNoOverflow(locator: Locator): Promise<void> {
	const metrics = await locator.evaluate((element) => ({
		clientHeight: element.clientHeight,
		clientWidth: element.clientWidth,
		scrollHeight: element.scrollHeight,
		scrollWidth: element.scrollWidth,
	}));
	expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
	expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight + 1);
}
