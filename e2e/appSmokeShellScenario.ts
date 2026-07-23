import { expect, type Page } from "@playwright/test";
import {
  expectActiveBucketRowPixels,
  expectDarkObjectTableHeader,
  expectTabCloseGeometryAndPixels,
} from "./appSmokeBrowserChromeVisualAssertions.js";
import { expectConnectionDialogPixels } from "./appSmokeDialogVisualAssertions.js";
import { expectBucketContextMenuPixels } from "./appSmokeMenuVisualAssertions.js";
import {
  expectExplorerShellPixels,
  expectInspectorResponsivePixels,
  visibleBox,
} from "./appSmokeShellVisualAssertions.js";
import {
  expectBrowserStatusLayoutAndPixels,
  expectToolbarFilterLayoutAndPixels,
} from "./appSmokeToolbarVisualAssertions.js";

export async function exerciseShellScenario(page: Page): Promise<void> {
  await expect(page.locator(".sidebar").getByText("Connections")).toBeVisible();
  await expect(page.locator(".sidebar").getByText("Bucky", { exact: true })).toHaveCount(0);
  await expect(page.getByText("AKIA...E2E · verified")).toBeVisible();
  await expect(page.getByRole("button", { name: "Providers menu" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Open bucket example-backups" })).toBeVisible();
  await expect(page.getByText("manifest.json").first()).toBeVisible();
  await expectActiveBucketRowPixels(page);
  await page.getByRole("button", { name: "Open bucket example-backups" }).click({
    button: "right",
  });
  const bucketMenu = page.getByRole("menu", { name: "Bucket actions" });
  await expect(bucketMenu.getByRole("menuitem", { name: "Open Bucket" })).toBeVisible();
  await expect(bucketMenu.getByRole("menuitem", { name: "Open in New Tab" })).toBeVisible();
  await expect(bucketMenu.getByRole("menuitem", { name: "Copy Bucket Name" })).toBeVisible();
  await expect(bucketMenu.getByRole("menuitem", { name: "Delete Bucket" })).toBeVisible();
  await expectBucketContextMenuPixels(page);
  await bucketMenu.getByRole("menuitem", { name: "Open Bucket" }).click();
  await expect(bucketMenu).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "Activate tab s3://example-backups/" })).toBeVisible();
  await expect(page.getByText("manifest.json").first()).toBeVisible();

  await exerciseConnectionDialog(page);
  await verifyBrowserChrome(page);
  await verifyResponsiveShellLayout(page);
  await selectManifestAndVerifyShellPixels(page);
}

async function exerciseConnectionDialog(page: Page): Promise<void> {
  await page.getByLabel("New connection").click();
  const connectionDialog = page.getByRole("dialog", { name: "New Connection" });
  await expect(connectionDialog).toBeVisible();
  await expect(
    connectionDialog.getByRole("heading", { exact: true, name: "New Connection" }),
  ).toBeVisible();
  await connectionDialog.getByLabel("Provider").selectOption("cloudflare-r2");
  await expect(connectionDialog.getByLabel("Provider")).toHaveValue("cloudflare-r2");
  await expect(connectionDialog.getByLabel("Endpoint URL")).toHaveValue(
    "https://<account-id>.r2.cloudflarestorage.com",
  );
  await expect(connectionDialog.getByLabel("Region")).toHaveValue("auto");
  await connectionDialog.getByLabel("Addressing style").selectOption("virtual");
  await expect(connectionDialog.getByLabel("Addressing style")).toHaveValue("virtual");
  const skipTlsVerification = connectionDialog.getByRole("checkbox", {
    name: "Skip TLS verification",
  });
  await skipTlsVerification.check();
  await expect(skipTlsVerification).toBeChecked();
  await skipTlsVerification.uncheck();
  await expect(skipTlsVerification).not.toBeChecked();
  const acceptHttpCredentialWarning = connectionDialog.getByRole("checkbox", {
    name: "Accept HTTP credential warning",
  });
  await acceptHttpCredentialWarning.check();
  await expect(acceptHttpCredentialWarning).toBeChecked();
  await acceptHttpCredentialWarning.uncheck();
  await expect(acceptHttpCredentialWarning).not.toBeChecked();
  await expectConnectionDialogPixels(connectionDialog);
  await page.setViewportSize({ width: 720, height: 820 });
  const narrowDialogBox = await visibleBox(connectionDialog, "narrow connection dialog");
  const narrowViewport = await page.evaluate(() => ({ height: innerHeight, width: innerWidth }));
  const narrowDialogRightInset = narrowViewport.width - narrowDialogBox.x - narrowDialogBox.width;
  const narrowDialogBottomInset =
    narrowViewport.height - narrowDialogBox.y - narrowDialogBox.height;
  expect(narrowDialogBox.width).toBeGreaterThanOrEqual(360);
  expect(narrowDialogBox.width).toBeLessThanOrEqual(Math.min(420, narrowViewport.width - 32));
  expect(narrowDialogBox.x).toBeGreaterThanOrEqual(15);
  expect(narrowDialogRightInset).toBeGreaterThanOrEqual(15);
  expect(Math.abs(narrowDialogBox.x - narrowDialogRightInset)).toBeLessThanOrEqual(2);
  expect(Math.abs(narrowDialogBox.y - narrowDialogBottomInset)).toBeLessThanOrEqual(2);
  await page.setViewportSize({ width: 1580, height: 1045 });
  await connectionDialog.getByLabel("Close dialog").click();
  await expect(connectionDialog).toHaveCount(0);
}

async function verifyBrowserChrome(page: Page): Promise<void> {
  const tableBox = await page.locator(".object-table").boundingBox();
  expect(tableBox?.width ?? 0).toBeGreaterThan(500);
  expect(tableBox?.height ?? 0).toBeGreaterThan(200);
  await expectToolbarFilterLayoutAndPixels(page);
  await expectBrowserStatusLayoutAndPixels(page);
  await expectTabCloseGeometryAndPixels(page);
  await page.getByLabel("New tab").click();
  const newTab = page.getByRole("tab", { name: "Activate tab New tab" });
  await expect(newTab).toBeVisible();
  await expect(newTab).toHaveAttribute("aria-selected", "true");
  const bucketTab = page.getByRole("tab", { name: "Activate tab s3://example-backups/" });
  await bucketTab.click();
  await expect(bucketTab).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("manifest.json").first()).toBeVisible();
  await expect(page.getByLabel("Browser status")).toContainText("End of prefix.");
  await newTab.click({ button: "middle" });
  await expect(newTab).toHaveCount(0);
}

export async function verifyResponsiveShellLayout(page: Page): Promise<void> {
  const sidebarBox = await visibleBox(page.locator(".sidebar"), "sidebar");
  const workspaceBox = await visibleBox(page.locator(".workspace"), "workspace");
  const topbarBox = await visibleBox(
    page.locator("header[aria-label='Workspace controls']"),
    "topbar",
  );
  const contentBox = await visibleBox(page.locator(".content-grid"), "content grid");
  const browserBox = await visibleBox(page.locator(".browser-panel"), "browser panel");
  const inspectorBox = await visibleBox(page.locator("aside.inspector"), "inspector");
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
  await expect(page.locator("[data-slot='dialog-overlay']")).toHaveCount(0);

  await expectCompactWorkspace(page, 960, 640);
  await expectCompactWorkspace(page, 1040, 900);
  await expectCompactWorkspace(page, 1100, 900);
  await expectCompactWorkspace(page, 1101, 900);
  await expectWideWorkspaceBoundary(page);

  await page.setViewportSize({ width: 1580, height: 1045 });
  await expect(page.locator("#workspace-inspector")).toBeVisible();
  await expect(page.locator("#workspace-inspector-sheet")).toHaveCount(0);
}

async function expectCompactWorkspace(page: Page, width: number, height: number): Promise<void> {
  await page.setViewportSize({ width, height });
  const sidebarBox = await visibleBox(page.locator(".sidebar"), `${width}px sidebar`);
  const workspaceBox = await visibleBox(page.locator(".workspace"), `${width}px workspace`);
  const contentBox = await visibleBox(page.locator(".content-grid"), `${width}px content grid`);
  const browserBox = await visibleBox(page.locator(".browser-panel"), `${width}px browser panel`);
  const sheetBox = await visibleBox(
    page.locator("#workspace-inspector-sheet"),
    `${width}px inspector sheet`,
  );
  const sheetHeaderBox = await visibleBox(
    page.locator("#workspace-inspector-sheet [data-slot='sheet-header']"),
    `${width}px inspector sheet header`,
  );
  const sheetCloseBox = await visibleBox(
    page.locator("#workspace-inspector-sheet [data-slot='sheet-close']"),
    `${width}px inspector sheet close`,
  );
  const sheetInspectorBox = await visibleBox(
    page.locator("#workspace-inspector-sheet aside.inspector"),
    `${width}px inspector sheet body`,
  );
  const toolbar = page.locator("[role='toolbar'][aria-label='Object browser']");
  const toolbarMetrics = await toolbar.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  const pathBox = await visibleBox(page.locator("#workspace-path"), `${width}px path input`);
  const filterBox = await visibleBox(
    page.locator("#toolbar-loaded-row-filter"),
    `${width}px filter input`,
  );

  expect(sidebarBox.width).toBeGreaterThan(230);
  expect(sidebarBox.width).toBeLessThan(270);
  expect(workspaceBox.x).toBeGreaterThanOrEqual(sidebarBox.x + sidebarBox.width - 1);
  expect(browserBox.width).toBeGreaterThan(650);
  expect(browserBox.x).toBeGreaterThanOrEqual(contentBox.x - 1);
  expect(browserBox.x + browserBox.width).toBeLessThanOrEqual(contentBox.x + contentBox.width + 1);
  expect(sheetBox.width).toBeGreaterThanOrEqual(300);
  expect(sheetBox.width).toBeLessThanOrEqual(400);
  expect(Math.abs(sheetBox.x + sheetBox.width - width)).toBeLessThanOrEqual(2);
  expect(sheetCloseBox.y).toBeGreaterThanOrEqual(sheetHeaderBox.y);
  expect(sheetCloseBox.y + sheetCloseBox.height).toBeLessThanOrEqual(
    sheetHeaderBox.y + sheetHeaderBox.height + 1,
  );
  expect(sheetInspectorBox.y).toBeGreaterThanOrEqual(sheetHeaderBox.y + sheetHeaderBox.height - 1);
  expect(toolbarMetrics.scrollWidth).toBeLessThanOrEqual(toolbarMetrics.clientWidth + 1);
  expect(pathBox.width).toBeGreaterThan(300);
  expect(filterBox.y).toBeGreaterThan(pathBox.y + 2);
  await expect(page.locator("#workspace-inspector")).toHaveCount(0);
  await expect(page.getByRole("separator", { name: "Resize inspector" })).toHaveCount(0);
}

async function expectWideWorkspaceBoundary(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 900 });
  const browserBox = await visibleBox(page.locator(".browser-panel"), "1280px browser panel");
  const pathBox = await visibleBox(
    page.getByRole("textbox", { name: "Path or S3 URI" }),
    "1280px path input",
  );
  const filterBox = await visibleBox(
    page.getByRole("textbox", { name: "Toolbar filter loaded rows" }),
    "1280px filter input",
  );

  expect(browserBox.width).toBeGreaterThan(600);
  expect(Math.abs(filterBox.y - pathBox.y)).toBeLessThanOrEqual(1);
  await expect(page.locator("#workspace-inspector")).toBeVisible();
  await expect(page.locator("#workspace-inspector-sheet")).toHaveCount(0);
  await expect(page.getByRole("separator", { name: "Resize inspector" })).toBeVisible();
}

async function selectManifestAndVerifyShellPixels(page: Page): Promise<void> {
  await expect(page.getByText("2026-06-05 03:15:00")).toBeVisible();
  await page.getByText("manifest.json").first().click();
  const inspector = page.locator("aside.inspector");
  await expect(inspector.getByRole("heading", { name: "manifest.json" })).toBeVisible();
  await expect(inspector.getByText("2026-06-05 03:15:00")).toBeVisible();
  await expectExplorerShellPixels(page);
  await expectInspectorResponsivePixels(page);
  await page.getByLabel("Theme: System").click();
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expectDarkObjectTableHeader(page);
}
