import { expect, type Locator, type Page } from "@playwright/test";
import { e2eBucket, e2eConnectionName, e2eManifestKey, e2eMaskedAccessKeyId } from "../src/preload/e2eMockFixtures.js";
import { expectRuntimeStatusAbsent, verifyResponsiveShellLayout } from "./responsiveShellLayout.js";
import { expectNoHorizontalOverflow, inspectorPanel, manifestRow, visibleBox } from "./workspace.js";

export async function exerciseShellScenario(page: Page): Promise<void> {
	await expect(page.locator(".sidebar").getByText("Connections")).toBeVisible();
	await expect(page.locator(".sidebar").getByText("Bucky", { exact: true })).toHaveCount(0);
	await expectRuntimeStatusAbsent(page.locator("[data-workspace-sidebar-surface='docked']"));
	const connectionRow = page.getByRole("button", { name: `Select connection ${e2eConnectionName}` });
	await expect(connectionRow).toContainText(e2eMaskedAccessKeyId);
	await expect(connectionRow).toHaveAccessibleDescription(`AWS S3 · us-east-1 · ${e2eMaskedAccessKeyId} Verified`);
	await expect(page.getByRole("button", { name: "Providers menu" })).toHaveCount(0);
	await expect(page.getByRole("button", { name: `Open bucket ${e2eBucket}` })).toBeVisible();
	await expect(page.getByText(e2eManifestKey).first()).toBeVisible();
	await expectActiveBucketRowLayout(page);
	await page.getByRole("button", { name: `Open bucket ${e2eBucket}` }).click({
		button: "right",
	});
	const bucketMenu = page.getByRole("menu", { name: `Bucket actions for ${e2eBucket}` });
	await expect(bucketMenu.getByRole("menuitem", { name: "Open Bucket" })).toBeVisible();
	await expect(bucketMenu.getByRole("menuitem", { name: "Open in New Tab" })).toBeVisible();
	await expect(bucketMenu.getByRole("menuitem", { name: "Copy Bucket Name" })).toBeVisible();
	await expect(bucketMenu.getByRole("menuitem", { name: "Delete Bucket" })).toBeVisible();
	await expect(bucketMenu.locator('[data-slot="context-menu-group"]')).toHaveCount(3);
	await expect(bucketMenu.locator('[data-slot="context-menu-separator"]')).toHaveCount(2);
	await expectBucketContextMenuLayout(page);
	await page.mouse.click(1000, 500);
	await expect(bucketMenu).toHaveCount(0);
	await page.getByRole("button", { name: `Open bucket ${e2eBucket}` }).click({
		button: "right",
	});
	await bucketMenu.getByRole("menuitem", { name: "Open Bucket" }).click();
	await expect(bucketMenu).toHaveCount(0);
	await expect(page.getByRole("tab", { name: `Activate tab s3://${e2eBucket}/` })).toBeVisible();
	await expect(page.getByText(e2eManifestKey).first()).toBeVisible();

	await exerciseConnectionDialog(page);
	await verifyBrowserChrome(page);
	await verifyResponsiveShellLayout(page);
	await selectManifestAndVerifyShellLayout(page);
}

async function exerciseConnectionDialog(page: Page): Promise<void> {
	const opener = page.getByRole("button", { name: "New connection" });
	await expect(opener).toBeVisible();
	const openerBox = await visibleBox(opener, "new connection sidebar action");
	expect(openerBox.height).toBeGreaterThanOrEqual(32);
	await opener.click();
	const connectionDialog = page.getByRole("dialog", { name: "New Connection" });
	await expect(connectionDialog).toBeVisible();
	await expect(connectionDialog).toHaveAccessibleDescription("Configure a storage connection.");
	await expect(connectionDialog.getByRole("heading", { exact: true, name: "New Connection" })).toBeVisible();
	const displayName = connectionDialog.getByLabel("Display name");
	await expect(displayName).toBeFocused();
	const importConnections = connectionDialog.getByRole("button", {
		name: "Import connections",
	});
	await page.keyboard.press("Shift+Tab");
	await expect(importConnections).toBeFocused();
	await page.keyboard.press("Tab");
	await expect(displayName).toBeFocused();

	await page.setViewportSize({ width: 960, height: 640 });
	await expect
		.poll(async () => {
			const geometry = await connectionDialogGeometry(connectionDialog);
			return geometry.dialog.top >= 15 && geometry.dialog.bottom <= 625;
		})
		.toBe(true);
	const invalidFocusGeometryBefore = await connectionDialogGeometry(connectionDialog);
	await connectionDialog.getByRole("button", { name: "Save connection" }).click();
	await expect(connectionDialog.getByLabel("Display name")).toBeFocused();
	await expect(connectionDialog.getByText("Display name is required.")).toBeVisible();
	const invalidFocusGeometryAfter = await connectionDialogGeometry(connectionDialog);
	expect(invalidFocusGeometryAfter.dialogScrollTop).toBe(0);
	expect(Math.abs(invalidFocusGeometryAfter.header.top - invalidFocusGeometryBefore.header.top)).toBeLessThanOrEqual(3);
	expect(Math.abs(invalidFocusGeometryAfter.footer.top - invalidFocusGeometryBefore.footer.top)).toBeLessThanOrEqual(3);
	expect(invalidFocusGeometryAfter.header.top).toBeGreaterThanOrEqual(invalidFocusGeometryAfter.dialog.top);
	expect(invalidFocusGeometryAfter.footer.bottom).toBeLessThanOrEqual(invalidFocusGeometryAfter.dialog.bottom);
	await page.setViewportSize({ width: 1580, height: 1045 });
	await connectionDialog.getByLabel("Provider").selectOption("cloudflare-r2");
	await expect(connectionDialog.getByLabel("Provider")).toHaveValue("cloudflare-r2");
	await expect(connectionDialog.getByLabel("Endpoint URL")).toHaveValue(
		"https://<account-id>.r2.cloudflarestorage.com",
	);
	await expect(connectionDialog.getByLabel("Region")).toHaveValue("auto");
	await connectionDialog.getByLabel("Addressing style").selectOption("virtual");
	await expect(connectionDialog.getByLabel("Addressing style")).toHaveValue("virtual");
	await expect(connectionDialog.getByLabel("Custom CA bundle path")).toHaveAccessibleDescription(
		"PEM bundle for this HTTPS endpoint; blank uses the system trust store.",
	);
	await expect(
		connectionDialog.getByRole("checkbox", {
			name: "I understand and accept sending credentials over HTTP",
		}),
	).toHaveCount(0);
	await connectionDialog.getByLabel("Endpoint URL").fill("http://127.0.0.1:9000");
	await connectionDialog.getByLabel("Access key ID").fill("R2_ACCESS");
	await connectionDialog.getByRole("textbox", { name: "Secret access key" }).fill("R2_SECRET");
	await expect(connectionDialog.getByRole("alert", { name: "Unencrypted credential transport" })).toContainText(
		"without transport encryption",
	);
	const acceptHttpCredentialWarning = connectionDialog.getByRole("checkbox", {
		name: "I understand and accept sending credentials over HTTP",
	});
	await expect(acceptHttpCredentialWarning).toHaveAttribute("aria-required", "true");
	await acceptHttpCredentialWarning.check();
	await expect(
		connectionDialog.getByRole("alert", {
			name: "Unencrypted credential transport accepted",
		}),
	).toContainText("HTTP credential risk accepted");
	await connectionDialog.getByLabel("Endpoint URL").fill("https://account.r2.cloudflarestorage.com");
	await expect(acceptHttpCredentialWarning).toHaveCount(0);
	const skipTlsVerification = connectionDialog.getByRole("checkbox", {
		name: "Skip TLS verification",
	});
	await skipTlsVerification.check();
	await expect(skipTlsVerification).toBeChecked();
	await expect(connectionDialog.getByRole("alert", { name: "TLS verification disabled" })).toContainText(
		"Server certificates will not be verified",
	);
	const acceptTlsRisk = connectionDialog.getByRole("checkbox", {
		name: "I understand and accept the TLS verification risk",
	});
	await expect(acceptTlsRisk).toHaveAttribute("aria-required", "true");
	await acceptTlsRisk.check();
	await expect(connectionDialog.getByRole("alert", { name: "TLS verification risk accepted" })).toContainText(
		"TLS verification risk accepted",
	);
	await skipTlsVerification.uncheck();
	await expect(skipTlsVerification).not.toBeChecked();
	await expect(acceptTlsRisk).toHaveCount(0);
	const fieldLayout = await connectionDialogFieldLayout(connectionDialog);
	expect(Math.abs(fieldLayout.displayName.top - fieldLayout.provider.top)).toBeLessThanOrEqual(1);
	expect(fieldLayout.provider.left).toBeGreaterThan(fieldLayout.displayName.right);
	expect(fieldLayout.endpoint.width).toBeGreaterThan(fieldLayout.displayName.width * 1.8);
	expect(Math.abs(fieldLayout.region.top - fieldLayout.addressing.top)).toBeLessThanOrEqual(1);
	expect(fieldLayout.addressing.left).toBeGreaterThan(fieldLayout.region.right);
	expect(Math.abs(fieldLayout.accessKeyId.top - fieldLayout.secretAccessKey.top)).toBeLessThanOrEqual(1);
	expect(fieldLayout.secretAccessKey.left).toBeGreaterThan(fieldLayout.accessKeyId.right);
	await expectConnectionDialogLayout(connectionDialog);
	const wideDialogBox = await visibleBox(connectionDialog, "wide connection dialog");
	expect(wideDialogBox.width).toBeGreaterThanOrEqual(640);
	await page.setViewportSize({ width: 720, height: 820 });
	const narrowDialogBox = await visibleBox(connectionDialog, "narrow connection dialog");
	const narrowViewport = await page.evaluate(() => ({ height: innerHeight, width: innerWidth }));
	const narrowDialogRightInset = narrowViewport.width - narrowDialogBox.x - narrowDialogBox.width;
	const narrowDialogBottomInset = narrowViewport.height - narrowDialogBox.y - narrowDialogBox.height;
	expect(narrowDialogBox.width).toBeGreaterThanOrEqual(640);
	expect(narrowDialogBox.width).toBeLessThanOrEqual(Math.min(700, narrowViewport.width - 32));
	expect(narrowDialogBox.x).toBeGreaterThanOrEqual(15);
	expect(narrowDialogRightInset).toBeGreaterThanOrEqual(15);
	expect(Math.abs(narrowDialogBox.x - narrowDialogRightInset)).toBeLessThanOrEqual(2);
	expect(Math.abs(narrowDialogBox.y - narrowDialogBottomInset)).toBeLessThanOrEqual(2);
	await page.setViewportSize({ width: 560, height: 760 });
	const compactDialogBox = await visibleBox(connectionDialog, "compact connection dialog");
	const compactViewportWidth = await page.evaluate(() => innerWidth);
	const compactMetrics = await connectionDialog.evaluate((element) => ({
		clientWidth: element.clientWidth,
		scrollWidth: element.scrollWidth,
		viewportClientWidth: element.querySelector<HTMLElement>("[data-slot='scroll-area-viewport']")?.clientWidth ?? 0,
		viewportScrollWidth: element.querySelector<HTMLElement>("[data-slot='scroll-area-viewport']")?.scrollWidth ?? 0,
	}));
	expect(compactDialogBox.width).toBeGreaterThanOrEqual(500);
	expect(compactDialogBox.width).toBeLessThanOrEqual(compactViewportWidth);
	expect(compactDialogBox.x).toBeGreaterThanOrEqual(0);
	expect(compactDialogBox.x + compactDialogBox.width).toBeLessThanOrEqual(compactViewportWidth);
	expect(compactMetrics.scrollWidth).toBeLessThanOrEqual(compactMetrics.clientWidth + 1);
	expect(compactMetrics.viewportScrollWidth).toBeLessThanOrEqual(compactMetrics.viewportClientWidth + 1);
	await page.setViewportSize({ width: 960, height: 640 });
	await expectCompactConnectionDialog(connectionDialog);
	await page.setViewportSize({ width: 1580, height: 1045 });
	await connectionDialog.getByRole("button", { name: "Cancel" }).click();
	await expect(connectionDialog).toHaveCount(0);
	await expect(opener).toBeFocused();
}

async function expectCompactConnectionDialog(connectionDialog: Locator): Promise<void> {
	const dialogBox = await visibleBox(connectionDialog, "compact connection dialog");
	const metrics = await connectionDialog.evaluate((element) => {
		const header = element.querySelector<HTMLElement>("[data-slot='dialog-header']");
		const scrollViewport = element.querySelector<HTMLElement>("[data-slot='scroll-area-viewport']");
		const footer = element.querySelector<HTMLElement>("[data-slot='dialog-footer']");
		if (!header || !scrollViewport || !footer) {
			throw new Error("Connection dialog shell regions were not rendered.");
		}
		return {
			footer: footer.getBoundingClientRect().toJSON(),
			header: header.getBoundingClientRect().toJSON(),
			root: {
				clientHeight: document.documentElement.clientHeight,
				clientWidth: document.documentElement.clientWidth,
				scrollHeight: document.documentElement.scrollHeight,
				scrollWidth: document.documentElement.scrollWidth,
			},
			scrollViewport: {
				clientHeight: scrollViewport.clientHeight,
				clientWidth: scrollViewport.clientWidth,
				rect: scrollViewport.getBoundingClientRect().toJSON(),
				scrollHeight: scrollViewport.scrollHeight,
				scrollWidth: scrollViewport.scrollWidth,
			},
		};
	});
	const cancelBox = await visibleBox(
		connectionDialog.getByRole("button", { name: "Cancel" }),
		"compact dialog Cancel action",
	);
	const saveBox = await visibleBox(
		connectionDialog.getByRole("button", { name: "Save connection" }),
		"compact dialog Save action",
	);
	const rightInset = 960 - dialogBox.x - dialogBox.width;
	const bottomInset = 640 - dialogBox.y - dialogBox.height;

	expect(dialogBox.x).toBeGreaterThanOrEqual(15);
	expect(rightInset).toBeGreaterThanOrEqual(15);
	expect(dialogBox.y).toBeGreaterThanOrEqual(15);
	expect(bottomInset).toBeGreaterThanOrEqual(15);
	expect(metrics.header.bottom).toBeLessThanOrEqual(metrics.scrollViewport.rect.top + 1);
	expect(metrics.scrollViewport.rect.bottom).toBeLessThanOrEqual(metrics.footer.top + 1);
	expect(metrics.scrollViewport.scrollHeight).toBeGreaterThan(metrics.scrollViewport.clientHeight);
	expect(metrics.scrollViewport.scrollWidth).toBeLessThanOrEqual(metrics.scrollViewport.clientWidth + 1);
	expect(metrics.root.scrollHeight).toBeLessThanOrEqual(metrics.root.clientHeight);
	expect(metrics.root.scrollWidth).toBeLessThanOrEqual(metrics.root.clientWidth);
	expect(Math.abs(cancelBox.y - saveBox.y)).toBeLessThanOrEqual(1);
	expect(cancelBox.y + cancelBox.height).toBeLessThanOrEqual(dialogBox.y + dialogBox.height);
	expect(saveBox.y + saveBox.height).toBeLessThanOrEqual(dialogBox.y + dialogBox.height);
}

async function connectionDialogGeometry(dialog: Locator): Promise<{
	dialog: { bottom: number; top: number };
	dialogScrollTop: number;
	footer: { bottom: number; top: number };
	header: { bottom: number; top: number };
}> {
	return dialog.evaluate((element) => {
		const header = element.querySelector<HTMLElement>("[data-slot='dialog-header']");
		const footer = element.querySelector<HTMLElement>("[data-slot='dialog-footer']");
		if (!header || !footer || !(element instanceof HTMLElement)) {
			throw new Error("Connection dialog should expose stable header and footer regions.");
		}
		const verticalBounds = (target: HTMLElement) => {
			const rect = target.getBoundingClientRect();
			return { bottom: rect.bottom, top: rect.top };
		};
		return {
			dialog: verticalBounds(element),
			dialogScrollTop: element.scrollTop,
			footer: verticalBounds(footer),
			header: verticalBounds(header),
		};
	});
}

async function connectionDialogFieldLayout(
	dialog: Locator,
): Promise<
	Record<
		"accessKeyId" | "addressing" | "displayName" | "endpoint" | "provider" | "region" | "secretAccessKey",
		{ left: number; right: number; top: number; width: number }
	>
> {
	return dialog.evaluate((element) => {
		const fieldBounds = (id: string) => {
			const control = element.querySelector<HTMLElement>(`#${id}`);
			const field = control?.closest<HTMLElement>("[data-slot='field']");
			if (!field) {
				throw new Error(`Connection control ${id} should be inside a shadcn Field.`);
			}
			const rect = field.getBoundingClientRect();
			return { left: rect.left, right: rect.right, top: rect.top, width: rect.width };
		};
		return {
			accessKeyId: fieldBounds("connection-access-key-id"),
			addressing: fieldBounds("connection-addressing-style"),
			displayName: fieldBounds("connection-display-name"),
			endpoint: fieldBounds("connection-endpoint-url"),
			provider: fieldBounds("connection-provider"),
			region: fieldBounds("connection-region"),
			secretAccessKey: fieldBounds("connection-secret-access-key"),
		};
	});
}

async function verifyBrowserChrome(page: Page): Promise<void> {
	const tableBox = await page.locator(".object-table").boundingBox();
	expect(tableBox?.width ?? 0).toBeGreaterThan(500);
	expect(tableBox?.height ?? 0).toBeGreaterThan(200);
	await expectToolbarFilterLayout(page);
	await expectBrowserStatusLayout(page);
	await expectTabStripGeometry(page);
	await page.getByRole("button", { name: "New tab", exact: true }).click();
	const newTab = page.getByRole("tab", { name: "Activate tab New tab", exact: true });
	await expect(newTab).toBeVisible();
	await expect(newTab).toHaveAttribute("aria-selected", "true");
	await expectTabStripGeometry(page);
	await page.getByRole("button", { name: "New tab", exact: true }).click();
	const secondNewTab = page.getByRole("tab", {
		name: "Activate tab New tab (2)",
		exact: true,
	});
	await expect(secondNewTab).toHaveAttribute("aria-selected", "true");
	const closingTabElementId = await newTab.getAttribute("id");
	const successorTabElementId = await secondNewTab.getAttribute("id");
	if (!closingTabElementId || !successorTabElementId) {
		throw new Error("Blank tabs should expose stable rendered ids.");
	}
	const closingTabElement = page.locator(`[id="${closingTabElementId}"]`);
	const successorTabElement = page.locator(`[id="${successorTabElementId}"]`);
	await newTab.click();
	await page.getByRole("button", { name: "Close tab New tab", exact: true }).click();
	await expect(closingTabElement).toHaveCount(0);
	await expect(successorTabElement).toHaveAttribute("aria-selected", "true");
	await expect(page.getByText("Tab context changed. Repeat the tab action to continue.")).toHaveCount(0);
	const bucketTab = page.getByRole("tab", { name: `Activate tab s3://${e2eBucket}/` });
	await bucketTab.click();
	await expect(bucketTab).toHaveAttribute("aria-selected", "true");
	await expectTabStripGeometry(page);
	await expect(page.getByText(e2eManifestKey).first()).toBeVisible();
	await expect(page.getByLabel("Browser status")).toContainText("End of prefix.");
	await successorTabElement.click({ button: "middle" });
	await expect(successorTabElement).toHaveCount(0);
}

async function selectManifestAndVerifyShellLayout(page: Page): Promise<void> {
	await expect(page.locator(".object-table").getByText("2026-06-05 03:15:00")).toBeVisible();
	await manifestRow(page).click();
	const inspector = inspectorPanel(page);
	await expect(inspector.getByRole("heading", { name: e2eManifestKey })).toBeVisible();
	await expect(inspector.getByText("2026-06-05 03:15:00")).toBeVisible();
	await expect(inspector).toBeVisible();
	expect(await inspector.evaluate((element) => element.clientWidth)).toBeGreaterThanOrEqual(280);
	await expectNoHorizontalOverflow(inspector);
	await page.getByLabel("Theme: System").click();
	await page.getByRole("menuitemradio", { name: "Dark" }).click();
	await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
}

async function expectActiveBucketRowLayout(page: Page): Promise<void> {
	const activeBucket = page.getByRole("button", { name: `Open bucket ${e2eBucket}` });
	await expect(activeBucket).toBeVisible();
	await expect(activeBucket).toHaveAttribute("data-active", "");
	await expectNoHorizontalOverflow(activeBucket);
}

async function expectBucketContextMenuLayout(page: Page): Promise<void> {
	const menu = page.getByRole("menu", { name: /^Bucket actions for / });
	await expect(menu).toBeVisible();
	const metrics = await menu.evaluate((element) => {
		const items = [...element.querySelectorAll('[data-slot="context-menu-item"]')];
		return {
			clientHeight: element.clientHeight,
			clientWidth: element.clientWidth,
			itemCount: items.length,
			scrollHeight: element.scrollHeight,
			scrollWidth: element.scrollWidth,
			textScrollWidths: items.map((item) => item.scrollWidth),
			textWidths: items.map((item) => item.clientWidth),
		};
	});
	expect(metrics.itemCount).toBe(4);
	expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
	expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight + 1);
	for (let index = 0; index < metrics.textWidths.length; index += 1) {
		expect(metrics.textScrollWidths[index]).toBeLessThanOrEqual(metrics.textWidths[index]! + 1);
	}
}

async function expectConnectionDialogLayout(dialog: Locator): Promise<void> {
	await expect(dialog).toBeVisible();
	const metrics = await dialog.evaluate((element) => {
		const close = element.querySelector("[data-slot='dialog-close']");
		const scrollViewport = element.querySelector("[data-slot='scroll-area-viewport']");
		if (!(element instanceof HTMLElement)) {
			throw new Error("Connection dialog should be an HTML element.");
		}
		if (!(close instanceof HTMLElement)) {
			throw new Error("Connection dialog should expose a close button.");
		}
		if (!(scrollViewport instanceof HTMLElement)) {
			throw new Error("Connection dialog should expose a scrollable form viewport.");
		}
		const style = getComputedStyle(element);
		const scrollViewportStyle = getComputedStyle(scrollViewport);
		return {
			cancelText: close.textContent?.trim(),
			clientHeight: element.clientHeight,
			clientWidth: element.clientWidth,
			nativeSelectCount: element.querySelectorAll("[data-slot='native-select']").length,
			overflowY: style.overflowY,
			scrollHeight: element.scrollHeight,
			scrollViewportClientHeight: scrollViewport.clientHeight,
			scrollViewportClientWidth: scrollViewport.clientWidth,
			scrollViewportOverflowY: scrollViewportStyle.overflowY,
			scrollViewportScrollHeight: scrollViewport.scrollHeight,
			scrollViewportScrollWidth: scrollViewport.scrollWidth,
			scrollWidth: element.scrollWidth,
			sectionCount: element.querySelectorAll("[data-slot='field-set']").length,
		};
	});
	// The dialog itself must not scroll; its form viewport is the only scroller.
	expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight + 1);
	expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
	expect(metrics.overflowY).toBe("hidden");
	expect(metrics.scrollViewportScrollHeight).toBeGreaterThan(metrics.scrollViewportClientHeight);
	expect(metrics.scrollViewportScrollWidth).toBeLessThanOrEqual(metrics.scrollViewportClientWidth + 1);
	expect(["auto", "scroll"]).toContain(metrics.scrollViewportOverflowY);
	expect(metrics.cancelText).toBe("Cancel");
	expect(metrics.nativeSelectCount).toBe(2);
	expect(metrics.sectionCount).toBeGreaterThanOrEqual(4);
}

async function expectToolbarFilterLayout(page: Page): Promise<void> {
	const toolbar = page.getByRole("toolbar", { name: "Object browser" });
	await expect(toolbar).toBeVisible();
	await expect(page.locator(".bucket-filter")).toHaveCount(1);
	await expect(page.getByRole("textbox", { name: "Toolbar filter loaded rows" })).toHaveCount(1);
	await expect(page.getByPlaceholder("Filter loaded rows")).toHaveCount(1);
	const metrics = await toolbar.evaluate((element) => {
		const filterElement = element.querySelector(".bucket-filter");
		const pathbar = element.querySelector("form[aria-label='Path navigation']");
		if (!(filterElement instanceof HTMLElement) || !(pathbar instanceof HTMLElement)) {
			throw new Error("Toolbar should expose one path bar and one filter control.");
		}
		const toolbarRect = element.getBoundingClientRect();
		const filterRect = filterElement.getBoundingClientRect();
		const pathbarRect = pathbar.getBoundingClientRect();
		return {
			filterRightGap: toolbarRect.right - filterRect.right,
			pathbarToFilterGap: filterRect.left - pathbarRect.right,
			scrollWidth: element.scrollWidth,
			toolbarWidth: element.clientWidth,
			verticalOffset: Math.abs(filterRect.y - pathbarRect.y),
		};
	});

	expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.toolbarWidth + 1);
	expect(metrics.pathbarToFilterGap).toBeGreaterThanOrEqual(0);
	expect(metrics.filterRightGap).toBeGreaterThanOrEqual(0);
	expect(metrics.verticalOffset).toBeLessThanOrEqual(1);
}

async function expectBrowserStatusLayout(page: Page): Promise<void> {
	const statusbar = page.getByLabel("Browser status");
	await expect(statusbar).toBeVisible();
	const metrics = await statusbar.evaluate((element) => {
		const groups = [...element.querySelectorAll("[data-slot='item-content']")];
		const first = groups[0]?.getBoundingClientRect();
		const second = groups[1]?.getBoundingClientRect();
		if (groups.length !== 2 || !first || !second) {
			throw new Error("Browser status should render primary and context status groups.");
		}
		return {
			groupGap: second.left - first.right,
			scrollWidth: element.scrollWidth,
			text: element.textContent ?? "",
			width: element.clientWidth,
		};
	});

	expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.width + 1);
	expect(metrics.groupGap).toBeGreaterThanOrEqual(0);
	expect(metrics.text).toContain("5 items");
	expect(metrics.text).toContain("No selection");
	expect(metrics.text).toContain("End of prefix.");
	expect(metrics.text).toContain(`${e2eConnectionName} · us-east-1`);
}

async function expectTabStripGeometry(page: Page): Promise<void> {
	const activeTabTrigger = page.getByRole("tab", { selected: true }).first();
	const activeTab = activeTabTrigger.locator("xpath=ancestor::*[@data-slot='button-group'][1]");
	const tabScrollArea = activeTab.locator("xpath=ancestor::*[@data-slot='scroll-area'][1]");
	await expect(activeTab).toBeVisible();
	const close = activeTab.getByRole("button", { name: /^Close tab / });
	const newTab = page.getByRole("button", { exact: true, name: "New tab" });
	const title = activeTabTrigger.locator("span").first();
	const [tabRect, tabScrollRect, closeRect, newTabRect, titleMetrics] = await Promise.all([
		activeTab.boundingBox(),
		tabScrollArea.boundingBox(),
		close.boundingBox(),
		newTab.boundingBox(),
		title.evaluate((element) => ({
			clientHeight: element.clientHeight,
			clientWidth: element.clientWidth,
			scrollHeight: element.scrollHeight,
			scrollWidth: element.scrollWidth,
		})),
	]);
	if (!tabRect || !tabScrollRect || !closeRect || !newTabRect) {
		throw new Error("Tab strip controls should expose layout boxes.");
	}

	const closeCenterY = closeRect.y + closeRect.height / 2;
	const newTabCenterY = newTabRect.y + newTabRect.height / 2;
	const tabCenterY = tabRect.y + tabRect.height / 2;
	const closeRightGap = tabRect.x + tabRect.width - closeRect.x - closeRect.width;

	expect(Math.abs(closeCenterY - tabCenterY)).toBeLessThanOrEqual(1.5);
	expect(Math.abs(newTabCenterY - tabCenterY)).toBeLessThanOrEqual(2);
	expect(closeRightGap).toBeGreaterThanOrEqual(0);
	expect(newTabRect.x - tabScrollRect.x - tabScrollRect.width).toBeGreaterThanOrEqual(0);
	expect(titleMetrics.scrollHeight).toBeLessThanOrEqual(titleMetrics.clientHeight + 1);
}
