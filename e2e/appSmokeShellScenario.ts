import { expect, type Locator, type Page } from "@playwright/test";
import { APP_SIDEBAR_OVERLAY_MAX_WIDTH } from "../src/renderer/src/components/app/useResponsiveAppSidebar.js";
import { WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH } from "../src/renderer/src/components/chrome/useWorkspaceToolbarLayout.js";
import {
  expectActiveBucketRowPixels,
  expectDarkObjectTableHeader,
  expectTabStripGeometryAndPixels,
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
  await expectRuntimeStatusAbsent(page.locator("[data-workspace-sidebar-surface='docked']"));
  const connectionRow = page.getByRole("button", { name: "Select connection AWS" });
  await expect(connectionRow).toContainText("AKIA...E2E");
  await expect(connectionRow).toHaveAccessibleDescription(
    "AWS S3 · us-east-1 · AKIA...E2E Verified",
  );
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
  const opener = page.getByRole("button", { name: "New connection" });
  await expect(opener).toBeVisible();
  const openerBox = await visibleBox(opener, "new connection sidebar action");
  expect(openerBox.height).toBeGreaterThanOrEqual(32);
  await opener.click();
  const connectionDialog = page.getByRole("dialog", { name: "New Connection" });
  await expect(connectionDialog).toBeVisible();
  await expect(connectionDialog).toHaveAccessibleDescription("Configure a storage connection.");
  await expect(
    connectionDialog.getByRole("heading", { exact: true, name: "New Connection" }),
  ).toBeVisible();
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
  const validationSummary = connectionDialog.getByRole("status", {
    name: "Connection validation summary",
  });
  await expect(validationSummary).toContainText("Fix 4 highlighted fields before saving.");
  const invalidFocusGeometryAfter = await connectionDialogGeometry(connectionDialog);
  expect(invalidFocusGeometryAfter.dialogScrollTop).toBe(0);
  expect(invalidFocusGeometryAfter.formScrollTop).toBe(0);
  expect(
    Math.abs(invalidFocusGeometryAfter.header.top - invalidFocusGeometryBefore.header.top),
  ).toBeLessThanOrEqual(3);
  expect(
    Math.abs(invalidFocusGeometryAfter.footer.top - invalidFocusGeometryBefore.footer.top),
  ).toBeLessThanOrEqual(3);
  expect(invalidFocusGeometryAfter.header.top).toBeGreaterThanOrEqual(
    invalidFocusGeometryAfter.dialog.top,
  );
  expect(invalidFocusGeometryAfter.footer.bottom).toBeLessThanOrEqual(
    invalidFocusGeometryAfter.dialog.bottom,
  );
  await validationSummary.getByRole("button", { name: "Review first invalid field" }).click();
  await expect(connectionDialog.getByLabel("Display name")).toBeFocused();
  await page.setViewportSize({ width: 560, height: 480 });
  await expect(validationSummary).toBeVisible();
  await expect(connectionDialog.getByRole("button", { name: "Cancel" })).toBeVisible();
  await expect(connectionDialog.getByRole("button", { name: "Save connection" })).toBeVisible();
  await expect
    .poll(async () => connectionControlIsInsideScrollViewport(connectionDialog, "Display name"))
    .toBe(true);
  const shortDialogGeometry = await connectionDialogGeometry(connectionDialog);
  expect(shortDialogGeometry.dialog.top).toBeGreaterThanOrEqual(15);
  expect(shortDialogGeometry.dialog.bottom).toBeLessThanOrEqual(465);
  expect(shortDialogGeometry.dialogScrollTop).toBe(0);
  expect(shortDialogGeometry.formScrollTop).toBe(0);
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
  await expect(
    connectionDialog.getByRole("alert", { name: "Unencrypted credential transport" }),
  ).toContainText("without transport encryption");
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
  await connectionDialog
    .getByLabel("Endpoint URL")
    .fill("https://account.r2.cloudflarestorage.com");
  await expect(acceptHttpCredentialWarning).toHaveCount(0);
  const skipTlsVerification = connectionDialog.getByRole("checkbox", {
    name: "Skip TLS verification",
  });
  await skipTlsVerification.check();
  await expect(skipTlsVerification).toBeChecked();
  await expect(
    connectionDialog.getByRole("alert", { name: "TLS verification disabled" }),
  ).toContainText("Server certificates will not be verified");
  const acceptTlsRisk = connectionDialog.getByRole("checkbox", {
    name: "I understand and accept the TLS verification risk",
  });
  await expect(acceptTlsRisk).toHaveAttribute("aria-required", "true");
  await acceptTlsRisk.check();
  await expect(
    connectionDialog.getByRole("alert", { name: "TLS verification risk accepted" }),
  ).toContainText("TLS verification risk accepted");
  await skipTlsVerification.uncheck();
  await expect(skipTlsVerification).not.toBeChecked();
  await expect(acceptTlsRisk).toHaveCount(0);
  const fieldLayout = await connectionDialogFieldLayout(connectionDialog);
  expect(Math.abs(fieldLayout.displayName.top - fieldLayout.provider.top)).toBeLessThanOrEqual(1);
  expect(fieldLayout.provider.left).toBeGreaterThan(fieldLayout.displayName.right);
  expect(fieldLayout.endpoint.width).toBeGreaterThan(fieldLayout.displayName.width * 1.8);
  expect(Math.abs(fieldLayout.region.top - fieldLayout.addressing.top)).toBeLessThanOrEqual(1);
  expect(fieldLayout.addressing.left).toBeGreaterThan(fieldLayout.region.right);
  expect(
    Math.abs(fieldLayout.accessKeyId.top - fieldLayout.secretAccessKey.top),
  ).toBeLessThanOrEqual(1);
  expect(fieldLayout.secretAccessKey.left).toBeGreaterThan(fieldLayout.accessKeyId.right);
  await expectConnectionDialogPixels(connectionDialog);
  const wideDialogBox = await visibleBox(connectionDialog, "wide connection dialog");
  expect(wideDialogBox.width).toBeGreaterThanOrEqual(640);
  await page.setViewportSize({ width: 720, height: 820 });
  const narrowDialogBox = await visibleBox(connectionDialog, "narrow connection dialog");
  const narrowViewport = await page.evaluate(() => ({ height: innerHeight, width: innerWidth }));
  const narrowDialogRightInset = narrowViewport.width - narrowDialogBox.x - narrowDialogBox.width;
  const narrowDialogBottomInset =
    narrowViewport.height - narrowDialogBox.y - narrowDialogBox.height;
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
    viewportClientWidth:
      element.querySelector<HTMLElement>("[data-slot='scroll-area-viewport']")?.clientWidth ?? 0,
    viewportScrollWidth:
      element.querySelector<HTMLElement>("[data-slot='scroll-area-viewport']")?.scrollWidth ?? 0,
  }));
  expect(compactDialogBox.width).toBeGreaterThanOrEqual(500);
  expect(compactDialogBox.width).toBeLessThanOrEqual(compactViewportWidth);
  expect(compactDialogBox.x).toBeGreaterThanOrEqual(0);
  expect(compactDialogBox.x + compactDialogBox.width).toBeLessThanOrEqual(compactViewportWidth);
  expect(compactMetrics.scrollWidth).toBeLessThanOrEqual(compactMetrics.clientWidth + 1);
  expect(compactMetrics.viewportScrollWidth).toBeLessThanOrEqual(
    compactMetrics.viewportClientWidth + 1,
  );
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
  expect(metrics.scrollViewport.scrollWidth).toBeLessThanOrEqual(
    metrics.scrollViewport.clientWidth + 1,
  );
  expect(metrics.root.scrollHeight).toBeLessThanOrEqual(metrics.root.clientHeight);
  expect(metrics.root.scrollWidth).toBeLessThanOrEqual(metrics.root.clientWidth);
  expect(Math.abs(cancelBox.y - saveBox.y)).toBeLessThanOrEqual(1);
  expect(cancelBox.y + cancelBox.height).toBeLessThanOrEqual(dialogBox.y + dialogBox.height);
  expect(saveBox.y + saveBox.height).toBeLessThanOrEqual(dialogBox.y + dialogBox.height);
}

async function connectionControlIsInsideScrollViewport(
  dialog: Locator,
  label: string,
): Promise<boolean> {
  return dialog.getByLabel(label).evaluate((element) => {
    const viewport = element.closest<HTMLElement>("[data-slot='scroll-area-viewport']");
    if (!viewport) {
      throw new Error("Connection control should be inside the dialog ScrollArea viewport.");
    }
    const controlRect = element.getBoundingClientRect();
    const viewportRect = viewport.getBoundingClientRect();
    return controlRect.top >= viewportRect.top && controlRect.bottom <= viewportRect.bottom;
  });
}

async function connectionDialogGeometry(dialog: Locator): Promise<{
  dialog: { bottom: number; top: number };
  dialogScrollTop: number;
  footer: { bottom: number; top: number };
  formScrollTop: number;
  header: { bottom: number; top: number };
}> {
  return dialog.evaluate((element) => {
    const header = element.querySelector<HTMLElement>("[data-slot='dialog-header']");
    const footer = element.querySelector<HTMLElement>("[data-slot='dialog-footer']");
    const form = element.querySelector<HTMLFormElement>("form");
    if (!header || !footer || !form || !(element instanceof HTMLElement)) {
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
      formScrollTop: form.scrollTop,
      header: verticalBounds(header),
    };
  });
}

async function connectionDialogFieldLayout(
  dialog: Locator,
): Promise<
  Record<
    | "accessKeyId"
    | "addressing"
    | "displayName"
    | "endpoint"
    | "provider"
    | "region"
    | "secretAccessKey",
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
  await expectToolbarFilterLayoutAndPixels(page);
  await expectBrowserStatusLayoutAndPixels(page);
  await expectTabStripGeometryAndPixels(page);
  await page.getByRole("button", { name: "New tab", exact: true }).click();
  const newTab = page.getByRole("tab", { name: "Activate tab New tab", exact: true });
  await expect(newTab).toBeVisible();
  await expect(newTab).toHaveAttribute("aria-selected", "true");
  await expectTabStripGeometryAndPixels(page);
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
  await expect(
    page.getByText("Tab context changed. Repeat the tab action to continue."),
  ).toHaveCount(0);
  const bucketTab = page.getByRole("tab", { name: "Activate tab s3://example-backups/" });
  await bucketTab.click();
  await expect(bucketTab).toHaveAttribute("aria-selected", "true");
  await expectTabStripGeometryAndPixels(page);
  await expect(page.getByText("manifest.json").first()).toBeVisible();
  await expect(page.getByLabel("Browser status")).toContainText("End of prefix.");
  await successorTabElement.click({ button: "middle" });
  await expect(successorTabElement).toHaveCount(0);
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
  const inspectorBox = await visibleBox(
    page.locator("#workspace-inspector"),
    `${width}px inspector panel`,
  );
  const drawer = page.locator(".transfer-drawer");
  const drawerMaxHeight = await drawer.evaluate((element) =>
    Number.parseFloat(getComputedStyle(element).maxHeight),
  );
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
  const filterBox = await visibleBox(
    page.locator("#toolbar-loaded-row-filter"),
    `${width}px filter input`,
  );

  expect(browserBox.width).toBeGreaterThan(650);
  expect(browserBox.x).toBeGreaterThanOrEqual(contentBox.x - 1);
  expect(browserBox.x + browserBox.width).toBeLessThanOrEqual(contentBox.x + contentBox.width + 1);
  expect(browserBox.height).toBeGreaterThan(100);
  expect(browserBox.height).toBeGreaterThan(inspectorBox.height);
  expect(inspectorBox.width).toBeGreaterThan(650);
  expect(inspectorBox.x).toBeGreaterThanOrEqual(contentBox.x - 1);
  expect(inspectorBox.x + inspectorBox.width).toBeLessThanOrEqual(
    contentBox.x + contentBox.width + 1,
  );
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
  const expectedToolbarLayout =
    toolbarMetrics.clientWidth <= WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH ? "compact" : "wide";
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

async function expectRuntimeStatusAbsent(sidebar: Locator): Promise<void> {
  await expect(sidebar.getByRole("region", { name: "Runtime status" })).toHaveCount(0);
  await expect(sidebar.getByText("Desktop actions", { exact: true })).toHaveCount(0);
  await expect(sidebar.getByText("Credentials", { exact: true })).toHaveCount(0);
}

async function verifyInspectorResize(page: Page): Promise<void> {
  const handle = page.getByRole("separator", { name: "Resize inspector" });
  const browser = page.locator(".browser-panel");
  const inspector = page.locator("#workspace-inspector");
  const handleBox = await visibleBox(handle, "inspector resize handle");
  const browserBefore = await visibleBox(browser, "browser before inspector resize");
  const inspectorBefore = await visibleBox(inspector, "inspector before resize");

  await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(handleBox.x - 32, handleBox.y + handleBox.height / 2, { steps: 5 });
  await page.mouse.up();

  const browserAfter = await visibleBox(browser, "browser after inspector resize");
  const inspectorAfter = await visibleBox(inspector, "inspector after resize");
  expect(browserAfter.width).toBeLessThan(browserBefore.width - 20);
  expect(inspectorAfter.width).toBeGreaterThan(inspectorBefore.width + 20);
  expect(browserAfter.width + inspectorAfter.width).toBeGreaterThan(
    browserBefore.width + inspectorBefore.width - 4,
  );
}

async function verifyCompactInspectorInteraction(page: Page): Promise<void> {
  await page.setViewportSize({ width: 960, height: 640 });
  const inspector = page.locator("#workspace-inspector");
  await expect(inspector).toBeVisible();
  await expect(page.locator(".content-grid")).toHaveCSS("flex-direction", "column");

  await page.locator(".object-table").getByText("README.md").first().click();
  await expect(inspector.getByRole("heading", { name: "README.md" })).toBeVisible();
  await inspector.getByRole("button", { name: "More object actions" }).click();
  await expect(page.getByRole("menuitem", { name: "Rewrite metadata" })).toBeVisible();
  await page.keyboard.press("Escape");

  await toggleResponsiveInspector(page);
  await expect(inspector).toHaveCount(0);
  await page.locator(".object-table").getByText("manifest.json").first().click();
  await toggleResponsiveInspector(page);
  const reopenedInspector = page.locator("#workspace-inspector");
  await expect(reopenedInspector).toBeVisible();
  await expect(reopenedInspector.getByRole("heading", { name: "manifest.json" })).toBeVisible();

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
  const inspector = page.locator("aside.inspector");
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
  await expect(page.getByRole("button", { name: "Sort by type" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sort by size" })).toBeVisible();

  const sizeSort = page.getByRole("button", { name: "Sort by size" });
  await sizeSort.focus();
  await page.setViewportSize({ width: 1101, height: 640 });
  await expect(page.getByRole("button", { name: /Sort objects\. Current sort:/u })).toBeFocused();

  await page.setViewportSize({ width: 1580, height: 1045 });
  await expect(page.getByRole("button", { name: "Sort by size" })).toBeFocused();
  const browserBox = await visibleBox(page.locator(".browser-panel"), "1580px browser panel");
  const pathBox = await visibleBox(
    page.getByRole("textbox", { name: "Path or S3 URI" }),
    "1580px path input",
  );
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

async function selectManifestAndVerifyShellPixels(page: Page): Promise<void> {
  const objectTable = page.locator(".object-table");
  await expect(objectTable.getByText("2026-06-05 03:15:00")).toBeVisible();
  await objectTable.getByText("manifest.json").first().click();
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
