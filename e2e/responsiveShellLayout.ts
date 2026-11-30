import { expect, type Locator, type Page } from "@playwright/test";
import { e2eManifestKey, e2eReadmeKey } from "../src/preload/e2eMockFixtures.js";
import { APP_SIDEBAR_OVERLAY_MAX_WIDTH } from "../src/renderer/src/components/app/useResponsiveAppSidebar.js";
import { WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH } from "../src/renderer/src/components/chrome/useWorkspaceToolbarLayout.js";
import { inspectorPanel, manifestRow, visibleBox } from "./workspace.js";

export async function verifyResponsiveShellLayout(page: Page): Promise<void> {
	await expect(page.locator(".content-grid")).toHaveCSS("flex-direction", "row");
	await expect
		.poll(async () => {
			const browser = await page.locator(".browser-panel").boundingBox();
			const inspector = await inspectorPanel(page).boundingBox();
			return browser && inspector ? browser.x + browser.width <= inspector.x + 2 : false;
		})
		.toBe(true);
	const sidebarBox = await visibleBox(page.locator(".sidebar"), "sidebar");
	const workspaceBox = await visibleBox(page.locator(".workspace"), "workspace");
	const topbarBox = await visibleBox(page.locator("header[aria-label='Workspace controls']"), "topbar");
	const contentBox = await visibleBox(page.locator(".content-grid"), "content grid");
	const browserBox = await visibleBox(page.locator(".browser-panel"), "browser panel");
	const inspectorBox = await visibleBox(inspectorPanel(page), "inspector");
	const drawerBox = await visibleBox(page.locator(".transfer-drawer"), "transfer drawer");

	expect(sidebarBox.width).toBeGreaterThan(250);
	expect(sidebarBox.width).toBeLessThan(330);
	expect(workspaceBox.x).toBeGreaterThanOrEqual(sidebarBox.x + sidebarBox.width - 1);
	expect(workspaceBox.width).toBeGreaterThan(1100);
	expect(topbarBox.y).toBeLessThan(contentBox.y);
	expect(contentBox.y).toBeGreaterThanOrEqual(topbarBox.y + topbarBox.height - 1);
	expect(browserBox.width).toBeGreaterThan(700);
	expect(inspectorBox.width).toBeGreaterThan(300);
	expect(browserBox.x + browserBox.width).toBeLessThanOrEqual(inspectorBox.x + 2);
	expect(drawerBox.y).toBeGreaterThanOrEqual(contentBox.y + contentBox.height - 2);
	await expect(page.locator("#workspace-inspector")).toBeVisible();
	await expect(page.locator("#workspace-inspector-sheet")).toHaveCount(0);
	const sidebarTrigger = page.locator("[data-slot='sidebar-trigger']");
	const sidebarRail = page.locator("[data-slot='sidebar-rail']");
	const sidebarState = page.locator("[data-slot='sidebar'][data-state]");
	await expect(sidebarTrigger).toBeVisible();
	await expect(sidebarRail).toHaveCount(1);
	await expect(sidebarState).toHaveAttribute("data-state", "expanded");
	await sidebarRail.click();
	await expect(sidebarState).toHaveAttribute("data-state", "collapsed");
	await sidebarTrigger.click();
	await expect(sidebarState).toHaveAttribute("data-state", "expanded");
	await expect
		.poll(async () => {
			const restoredWorkspaceBox = await page.locator(".workspace").boundingBox();
			return Math.max(
				Math.abs((restoredWorkspaceBox?.x ?? 0) - workspaceBox.x),
				Math.abs((restoredWorkspaceBox?.width ?? 0) - workspaceBox.width),
			);
		})
		.toBeLessThanOrEqual(2);
	await expect(page.locator("[data-slot='dialog-overlay']")).toHaveCount(0);
	await verifyInspectorResize(page);

	await expectCompactWorkspace(page, 960, 640);
	await expectCompactWorkspace(page, 1040, 900);
	await expectCompactWorkspace(page, 1100, 900);
	await expectCompactWorkspace(page, 1101, 900);
	await verifySupportedOverlaySidebar(page);
	await verifyCompactInspectorInteraction(page);
	await verifySidebarAwareInspectorLayout(page);
	await expectWideWorkspaceBoundary(page);

	await page.setViewportSize({ width: 1580, height: 1045 });
	await expect(page.locator("#workspace-inspector")).toBeVisible();
	await expect(page.locator("#workspace-inspector-sheet")).toHaveCount(0);
}

async function expectCompactWorkspace(page: Page, width: number, height: number): Promise<void> {
	await page.setViewportSize({ width, height });
	const contentGrid = page.locator(".content-grid");
	await expect(contentGrid).toHaveCSS("flex-direction", "column");
	await expectResponsiveSidebarLayout(page, width);
	const workspaceBox = await visibleBox(page.locator(".workspace"), `${width}px workspace`);
	const contentBox = await visibleBox(contentGrid, `${width}px content grid`);
	const browserBox = await visibleBox(page.locator(".browser-panel"), `${width}px browser panel`);
	const inspectorBox = await visibleBox(page.locator("#workspace-inspector"), `${width}px inspector panel`);
	const drawer = page.locator(".transfer-drawer");
	const drawerMaxHeight = await drawer.evaluate((element) => Number.parseFloat(getComputedStyle(element).maxHeight));
	const handleBox = await visibleBox(
		page.getByRole("separator", { name: "Resize inspector" }),
		`${width}px inspector handle`,
	);
	const toolbar = page.locator("[role='toolbar'][aria-label='Object browser']");
	const toolbarMetrics = await toolbar.evaluate((element) => ({
		clientWidth: element.clientWidth,
		scrollWidth: element.scrollWidth,
	}));
	const pathBox = await visibleBox(page.locator("#workspace-path"), `${width}px path input`);
	const filterBox = await visibleBox(page.locator("#toolbar-loaded-row-filter"), `${width}px filter input`);

	expect(browserBox.width).toBeGreaterThan(650);
	expect(browserBox.x).toBeGreaterThanOrEqual(contentBox.x - 1);
	expect(browserBox.x + browserBox.width).toBeLessThanOrEqual(contentBox.x + contentBox.width + 1);
	expect(browserBox.height).toBeGreaterThan(100);
	expect(browserBox.height).toBeGreaterThan(inspectorBox.height);
	expect(inspectorBox.width).toBeGreaterThan(650);
	expect(inspectorBox.x).toBeGreaterThanOrEqual(contentBox.x - 1);
	expect(inspectorBox.x + inspectorBox.width).toBeLessThanOrEqual(contentBox.x + contentBox.width + 1);
	expect(inspectorBox.y).toBeGreaterThanOrEqual(browserBox.y + browserBox.height - 1);
	expect(handleBox.y).toBeGreaterThanOrEqual(browserBox.y + browserBox.height - 2);
	expect(handleBox.y + handleBox.height).toBeLessThanOrEqual(inspectorBox.y + 2);
	expect(toolbarMetrics.scrollWidth).toBeLessThanOrEqual(toolbarMetrics.clientWidth + 1);
	expect(pathBox.width).toBeGreaterThan(300);
	expect(filterBox.width).toBeGreaterThan(300);
	expect(filterBox.y).toBeGreaterThan(pathBox.y + 2);
	if (height >= 768 && workspaceBox.width >= 960) {
		expect(drawerMaxHeight).toBeGreaterThan(200);
	} else {
		expect(drawerMaxHeight).toBeLessThanOrEqual(150);
	}
	const expectedToolbarLayout = toolbarMetrics.clientWidth <= WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH ? "compact" : "wide";
	await expect(toolbar).toHaveAttribute("data-layout", expectedToolbarLayout);
	if (expectedToolbarLayout === "compact") {
		await expect(page.getByRole("button", { name: "More workspace actions" })).toBeVisible();
		await expect(page.getByRole("button", { name: /^(?:Hide|Show) inspector$/u })).toHaveCount(0);
	} else {
		await expect(page.getByRole("button", { name: "More workspace actions" })).toHaveCount(0);
		await expect(page.getByRole("button", { name: /^(?:Hide|Show) inspector$/u })).toBeVisible();
	}
	await expect(page.locator("[data-slot='sheet-overlay']")).toHaveCount(0);
	await expect(page.locator("#workspace-inspector-sheet")).toHaveCount(0);
}

async function expectResponsiveSidebarLayout(page: Page, width: number): Promise<void> {
	const workspace = page.locator(".workspace");

	if (width <= APP_SIDEBAR_OVERLAY_MAX_WIDTH) {
		await expect(page.locator(".sidebar")).toHaveCount(0);
		await expect
			.poll(async () => {
				const workspaceBox = await workspace.boundingBox();
				return Math.max(workspaceBox?.x ?? width, width - (workspaceBox?.width ?? 0));
			})
			.toBeLessThanOrEqual(1);
		return;
	}

	const dockedSidebar = page.locator("[data-workspace-sidebar-surface='docked']");
	await expect(dockedSidebar).toBeVisible();
	const sidebarBox = await visibleBox(dockedSidebar, `${width}px sidebar`);
	expect(sidebarBox.width).toBeGreaterThan(230);
	expect(sidebarBox.width).toBeLessThan(270);
	await expect
		.poll(async () => {
			const workspaceBox = await workspace.boundingBox();
			return (workspaceBox?.x ?? 0) - (sidebarBox.x + sidebarBox.width - 1);
		})
		.toBeGreaterThanOrEqual(0);
}

async function verifySupportedOverlaySidebar(page: Page): Promise<void> {
	await page.setViewportSize({ width: 960, height: 640 });
	await expect(page.locator(".sidebar")).toHaveCount(0);
	const workspace = page.locator(".workspace");
	const workspaceBefore = await visibleBox(workspace, "workspace before navigation overlay");
	const sidebarTrigger = page.locator("[data-slot='sidebar-trigger']");

	await sidebarTrigger.click();
	const navigation = page.getByRole("dialog", { name: "Navigation" });
	await expect(navigation).toBeVisible();
	const overlaySidebar = navigation.locator("[data-workspace-sidebar-surface='overlay']");
	await expectRuntimeStatusAbsent(overlaySidebar);
	const newConnection = overlaySidebar.getByRole("button", { name: "New connection" });
	await expect(newConnection).toBeVisible();
	const newConnectionBox = await visibleBox(newConnection, "overlay new connection action");
	expect(newConnectionBox.height).toBeGreaterThanOrEqual(32);
	expect(newConnectionBox.width).toBeGreaterThan(200);
	const overlaySidebarBox = await visibleBox(overlaySidebar, "supported-width navigation overlay");
	const workspaceAfter = await visibleBox(workspace, "workspace behind navigation overlay");
	expect(overlaySidebarBox.width).toBeGreaterThan(230);
	expect(overlaySidebarBox.width).toBeLessThan(270);
	expect(Math.abs(workspaceAfter.x - workspaceBefore.x)).toBeLessThanOrEqual(1);
	expect(Math.abs(workspaceAfter.width - workspaceBefore.width)).toBeLessThanOrEqual(1);

	await newConnection.click();
	const connectionDialog = page.getByRole("dialog", { name: "New Connection" });
	await expect(connectionDialog.getByLabel("Display name")).toBeFocused();
	await page.keyboard.press("Escape");
	await expect(connectionDialog).toHaveCount(0);
	await expect(newConnection).toBeFocused();
	await expect(navigation).toBeVisible();

	await page.locator("[data-slot='sheet-overlay']").click({ position: { x: 900, y: 320 } });
	await expect(navigation).toHaveCount(0);
	await expect(sidebarTrigger).toBeFocused();
}

export async function expectRuntimeStatusAbsent(sidebar: Locator): Promise<void> {
	await expect(sidebar.getByRole("region", { name: "Runtime status" })).toHaveCount(0);
	await expect(sidebar.getByText("Desktop actions", { exact: true })).toHaveCount(0);
	await expect(sidebar.getByText("Credentials", { exact: true })).toHaveCount(0);
}

async function verifyInspectorResize(page: Page): Promise<void> {
	const handle = page.getByRole("separator", { name: "Resize inspector" });
	// Orientation transitions can leave either panel clamped at its minSize, resting
	// the separator on that bound so a drag toward it has no room to move. Drag toward
	// the side with more slack first; dragging back then has the room that drag freed.
	const ariaValue = async (name: string): Promise<number> => {
		const value = await handle.getAttribute(name);
		if (value === null) {
			throw new Error(`Inspector resize handle should expose ${name}.`);
		}
		return Number(value);
	};
	const [valueMin, valueNow, valueMax] = await Promise.all([
		ariaValue("aria-valuemin"),
		ariaValue("aria-valuenow"),
		ariaValue("aria-valuemax"),
	]);
	const growBrowserFirst = valueMax - valueNow >= valueNow - valueMin;
	await dragInspectorHandle(page, growBrowserFirst ? 40 : -40);
	await dragInspectorHandle(page, growBrowserFirst ? -40 : 40);
}

async function dragInspectorHandle(page: Page, deltaX: number): Promise<void> {
	const handle = page.getByRole("separator", { name: "Resize inspector" });
	const browser = page.locator(".browser-panel");
	const inspector = page.locator("#workspace-inspector");
	const handleBox = await visibleBox(handle, "inspector resize handle");
	const browserBefore = await visibleBox(browser, "browser before inspector resize");
	const inspectorBefore = await visibleBox(inspector, "inspector before resize");
	const handleX = handleBox.x + handleBox.width / 2;
	const handleY = handleBox.y + handleBox.height / 2;

	await page.mouse.move(handleX, handleY);
	await page.mouse.down();
	await page.mouse.move(handleX + deltaX, handleY, { steps: 5 });
	await page.mouse.up();

	const browserAfter = await visibleBox(browser, "browser after inspector resize");
	const inspectorAfter = await visibleBox(inspector, "inspector after resize");
	const direction = Math.sign(deltaX);
	expect((browserAfter.width - browserBefore.width) * direction).toBeGreaterThan(20);
	expect((inspectorBefore.width - inspectorAfter.width) * direction).toBeGreaterThan(20);
	expect(browserAfter.width + inspectorAfter.width).toBeGreaterThan(browserBefore.width + inspectorBefore.width - 4);
}

async function verifyCompactInspectorInteraction(page: Page): Promise<void> {
	await page.setViewportSize({ width: 960, height: 640 });
	const inspector = page.locator("#workspace-inspector");
	await expect(inspector).toBeVisible();
	await expect(page.locator(".content-grid")).toHaveCSS("flex-direction", "column");

	await page.locator(".object-table").getByText(e2eReadmeKey).first().click();
	await expect(inspector.getByRole("heading", { name: e2eReadmeKey })).toBeVisible();
	await inspector.getByRole("button", { name: "More object actions" }).click();
	await expect(page.getByRole("menuitem", { name: "Rewrite metadata" })).toBeVisible();
	await page.keyboard.press("Escape");

	await toggleResponsiveInspector(page);
	await expect(inspector).toHaveCount(0);
	await manifestRow(page).click();
	await toggleResponsiveInspector(page);
	const reopenedInspector = page.locator("#workspace-inspector");
	await expect(reopenedInspector).toBeVisible();
	await expect(reopenedInspector.getByRole("heading", { name: e2eManifestKey })).toBeVisible();

	await reopenedInspector.getByRole("button", { name: "More object actions" }).focus();
	await page.keyboard.press("Control+I");
	await expect(reopenedInspector).toHaveCount(0);
	await expect(page.getByRole("grid", { name: "Object list" })).toBeFocused();
	await page.keyboard.press("Control+I");
	await expect(page.locator("#workspace-inspector")).toBeVisible();
}

async function toggleResponsiveInspector(page: Page): Promise<void> {
	const directToggle = page.getByRole("button", { name: /^(?:Hide|Show) inspector$/u });
	if (await directToggle.isVisible()) {
		await directToggle.click();
		return;
	}
	await page.getByRole("button", { name: "More workspace actions" }).click();
	await page.getByRole("menuitemcheckbox", { name: "Inspector" }).click();
}

async function verifySidebarAwareInspectorLayout(page: Page): Promise<void> {
	await page.setViewportSize({ width: 1400, height: 900 });
	const sidebarTrigger = page.locator("[data-slot='sidebar-trigger']");
	const sidebarState = page.locator("[data-slot='sidebar'][data-state]");
	const contentGrid = page.locator(".content-grid");
	const inspector = inspectorPanel(page);
	await expect(contentGrid).toHaveCSS("flex-direction", "column");
	await inspector.evaluate((element) => {
		element.dataset.persistenceProbe = "same-inspector";
	});

	await sidebarTrigger.click();
	await expect(sidebarState).toHaveAttribute("data-state", "collapsed");
	await expect(contentGrid).toHaveCSS("flex-direction", "row");
	await expect(page.locator("#workspace-inspector")).toBeVisible();
	await expect(inspector).toHaveAttribute("data-persistence-probe", "same-inspector");

	await sidebarTrigger.click();
	await expect(sidebarState).toHaveAttribute("data-state", "expanded");
	await expect(contentGrid).toHaveCSS("flex-direction", "column");
	await expect(inspector).toHaveAttribute("data-persistence-probe", "same-inspector");

	const objectAddress = inspector.getByRole("button", { name: "Object address" });
	await objectAddress.click();
	await expect(objectAddress).toHaveAttribute("aria-expanded", "true");
	await objectAddress.focus();
	await page.setViewportSize({ width: 1280, height: 900 });
	await expect(contentGrid).toHaveCSS("flex-direction", "column");
	await expect(inspector).toHaveAttribute("data-persistence-probe", "same-inspector");
	await expect(objectAddress).toHaveAttribute("aria-expanded", "true");
	await expect(objectAddress).toBeFocused();

	await page.setViewportSize({ width: 1580, height: 1045 });
	await expect(contentGrid).toHaveCSS("flex-direction", "row");
	await expect(inspector).toHaveAttribute("data-persistence-probe", "same-inspector");
	await expect(objectAddress).toHaveAttribute("aria-expanded", "true");
	await expect(objectAddress).toBeFocused();
}

async function expectWideWorkspaceBoundary(page: Page): Promise<void> {
	await page.setViewportSize({ width: 1280, height: 900 });
	await expect(page.locator(".content-grid")).toHaveCSS("flex-direction", "column");
	await expect(page.getByRole("button", { name: "Sort by Type, ascending" })).toBeVisible();
	await expect(page.getByRole("button", { name: "Sort by Size, ascending" })).toBeVisible();

	const sizeSort = page.getByRole("button", { name: "Sort by Size, ascending" });
	await sizeSort.focus();
	await page.setViewportSize({ width: 1101, height: 640 });
	await expect(page.getByRole("button", { name: /Sort objects\./u })).toBeFocused();

	await page.setViewportSize({ width: 1580, height: 1045 });
	await expect(page.getByRole("button", { name: "Sort by Size, ascending" })).toBeFocused();
	const browserBox = await visibleBox(page.locator(".browser-panel"), "1580px browser panel");
	const pathBox = await visibleBox(page.getByRole("textbox", { name: "Path or S3 URI" }), "1580px path input");
	const filterBox = await visibleBox(
		page.getByRole("textbox", { name: "Toolbar filter loaded rows" }),
		"1580px filter input",
	);

	expect(browserBox.width).toBeGreaterThan(600);
	expect(Math.abs(filterBox.y - pathBox.y)).toBeLessThanOrEqual(1);
	await expect(page.locator("#workspace-inspector")).toBeVisible();
	await expect(page.locator("#workspace-inspector-sheet")).toHaveCount(0);
	await expect(page.getByRole("separator", { name: "Resize inspector" })).toBeVisible();
}
