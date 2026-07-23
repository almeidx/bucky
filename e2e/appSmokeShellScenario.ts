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
  await expect(page.getByRole("tab", { name: "Activate tab example-backups" })).toBeVisible();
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
  expect(narrowDialogBox.width).toBeGreaterThanOrEqual(narrowViewport.width * 0.95);
  expect(narrowDialogBox.height).toBeGreaterThanOrEqual(narrowViewport.height * 0.95);
  expect(narrowDialogBox.x).toBeLessThanOrEqual(32);
  expect(narrowDialogBox.y).toBeLessThanOrEqual(32);
  expect(narrowDialogRightInset).toBeLessThanOrEqual(32);
  expect(narrowDialogBottomInset).toBeLessThanOrEqual(32);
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
  await page.getByRole("tab", { name: "Activate tab example-backups" }).click();
  await expect(page.getByText("manifest.json").first()).toBeVisible();
  await newTab.click({ button: "middle" });
  await expect(newTab).toHaveCount(0);
}

async function verifyResponsiveShellLayout(page: Page): Promise<void> {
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
  await expect(page.locator("[data-slot='dialog-overlay']")).toHaveCount(0);

  await page.setViewportSize({ width: 1040, height: 900 });
  const narrowSidebarBox = await visibleBox(page.locator(".sidebar"), "narrow sidebar");
  const narrowWorkspaceBox = await visibleBox(page.locator(".workspace"), "narrow workspace");
  const narrowContentBox = await visibleBox(page.locator(".content-grid"), "narrow content grid");
  const narrowBrowserBox = await visibleBox(page.locator(".browser-panel"), "narrow browser panel");
  const narrowDrawerBox = await visibleBox(
    page.locator(".transfer-drawer"),
    "narrow transfer drawer",
  );

  expect(narrowSidebarBox.width).toBeGreaterThan(230);
  expect(narrowSidebarBox.width).toBeLessThan(270);
  expect(narrowWorkspaceBox.x).toBeGreaterThanOrEqual(
    narrowSidebarBox.x + narrowSidebarBox.width - 1,
  );
  await expect(page.locator("aside.inspector")).toBeHidden();
  expect(narrowBrowserBox.width).toBeGreaterThan(650);
  expect(narrowBrowserBox.x).toBeGreaterThanOrEqual(narrowContentBox.x - 1);
  expect(narrowBrowserBox.x + narrowBrowserBox.width).toBeLessThanOrEqual(
    narrowContentBox.x + narrowContentBox.width + 1,
  );
  expect(narrowDrawerBox.y).toBeGreaterThanOrEqual(
    narrowContentBox.y + narrowContentBox.height - 2,
  );

  await page.setViewportSize({ width: 1580, height: 1045 });
  await expect(page.locator("aside.inspector")).toBeVisible();
}

async function selectManifestAndVerifyShellPixels(page: Page): Promise<void> {
  await expect(page.getByText("2026-06-05 03:15:00")).toBeVisible();
  await page.getByText("manifest.json").first().click();
  await expect(page.getByText("s3://example-backups/manifest.json")).toBeVisible();
  await expect(page.locator("aside.inspector").getByText("2026-06-05 03:15:00")).toBeVisible();
  await expectExplorerShellPixels(page);
  await expectInspectorResponsivePixels(page);
  await page.getByLabel("Theme: System").click();
  await page.getByLabel("Theme: Light").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expectDarkObjectTableHeader(page);
}
