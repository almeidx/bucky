import { _electron as electron, expect, test, type Locator, type Page } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";
import { inflateSync } from "node:zlib";

test.setTimeout(60_000);

test("boots the Electron explorer shell with the preload bridge and renderer", async () => {
  const tempDir = await mkdtemp(join(tmpdir(), "bucky-e2e-"));
  const env: Record<string, string> = {
    ...stringEnv(),
    BUCKY_E2E_MOCK: "1",
    ELECTRON_DISABLE_SECURITY_WARNINGS: "true",
    ELECTRON_OZONE_PLATFORM_HINT: "x11",
    GDK_BACKEND: "x11",
    NODE_ENV: "test",
    XDG_CONFIG_HOME: join(tempDir, "config"),
    XDG_RUNTIME_DIR: join(tempDir, "runtime"),
    XDG_STATE_HOME: join(tempDir, "state"),
  };
  delete env.WAYLAND_DISPLAY;
  const app = await electron.launch({
    args: ["--ozone-platform=x11", resolve(".")],
    env,
  });

  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 1580, height: 1045 });
    await expect(page).toHaveTitle("Bucky");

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
    await page.keyboard.press("Escape");
    await expect(bucketMenu).toHaveCount(0);

    await page.getByLabel("New connection").click();
    const connectionDialog = page.getByRole("dialog", { name: "New Connection dialog" });
    await expect(connectionDialog).toBeVisible();
    await expect(connectionDialog.getByRole("heading", { name: "New Connection" })).toBeVisible();
    await expectConnectionDialogPixels(page);
    await connectionDialog.getByLabel("Close dialog").click();
    await expect(connectionDialog).toHaveCount(0);

    const tableBox = await page.locator(".object-table").boundingBox();
    expect(tableBox?.width ?? 0).toBeGreaterThan(500);
    expect(tableBox?.height ?? 0).toBeGreaterThan(200);
    await expectToolbarFilterLayoutAndPixels(page);
    await expectBrowserStatusLayoutAndPixels(page);
    await expectTabCloseGeometryAndPixels(page);
    await page.getByLabel("New tab").click();
    const newTab = page.getByRole("button", { name: "Activate tab New tab" });
    await expect(newTab).toBeVisible();
    await page.getByRole("button", { name: "Activate tab example-backups" }).click();
    await expect(page.getByText("manifest.json").first()).toBeVisible();
    await newTab.click({ button: "middle" });
    await expect(newTab).toHaveCount(0);

    const sidebarBox = await visibleBox(page.locator(".sidebar"), "sidebar");
    const workspaceBox = await visibleBox(page.locator(".workspace"), "workspace");
    const topbarBox = await visibleBox(page.locator(".topbar"), "topbar");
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
    await expect(page.locator(".modal-backdrop")).toHaveCount(0);

    await page.setViewportSize({ width: 1040, height: 900 });
    const narrowSidebarBox = await visibleBox(page.locator(".sidebar"), "narrow sidebar");
    const narrowWorkspaceBox = await visibleBox(page.locator(".workspace"), "narrow workspace");
    const narrowContentBox = await visibleBox(page.locator(".content-grid"), "narrow content grid");
    const narrowBrowserBox = await visibleBox(
      page.locator(".browser-panel"),
      "narrow browser panel",
    );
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

    const inspector = page.locator("aside.inspector");
    const objectList = page.getByLabel("Object list");
    const manifestObjectRow = page.locator(".object-table").getByText("manifest.json").first();
    const previewDialog = page.getByRole("dialog", { name: "Object preview" });
    await page.keyboard.press("F2");
    const renameDialog = page.getByRole("dialog", { name: "Rename File dialog" });
    await expect(renameDialog.getByRole("heading", { name: "Rename File" })).toBeVisible();
    await expect(renameDialog.getByText("Bucket root")).toBeVisible();
    await expect(renameDialog.getByLabel("New file name")).toHaveValue("manifest.json");
    await expect(renameDialog.getByLabel("Rename file")).toBeDisabled();
    await expectRenameFileDialogPixels(renameDialog);
    await page.keyboard.press("Escape");
    await expect(renameDialog).toHaveCount(0);

    await page.keyboard.press("Control+I");
    await expect(inspector).toHaveAttribute("aria-hidden", "true");
    await page.keyboard.press("Space");
    await expect(inspector).toHaveAttribute("aria-hidden", "true");
    await expect(previewDialog.locator(".preview-text")).toContainText('"status": "ok"');
    await page.keyboard.press("Control+F");
    const previewFind = previewDialog.getByRole("textbox", { name: "Find in preview" });
    await expect(previewFind).toBeFocused();
    await previewFind.fill("status");
    await expect(previewDialog.getByText("1 match")).toBeVisible();
    await expect(previewDialog.locator(".preview-find-match")).toContainText("status");
    await expectPreviewPopoverLayout(page);
    await expectPreviewPopoverPixels(page);
    await page.keyboard.press("Escape");
    await expect(previewDialog).toHaveCount(0);

    await manifestObjectRow.click({ button: "right" });
    const selectionMenu = page.getByRole("menu", { name: "Selection actions" });
    await expect(selectionMenu).toBeVisible();
    await expectContextMenuPixels(page);
    await selectionMenu.getByRole("menuitem", { name: "Preview" }).click();
    await expect(previewDialog.locator(".preview-text")).toContainText('"status": "ok"');
    await page.keyboard.press("Escape");
    await expect(previewDialog).toHaveCount(0);

    await page.getByLabel("Open diagnostics").click();
    const diagnostics = page.getByRole("complementary", { name: "Diagnostics" });
    await expect(diagnostics).toBeVisible();
    await expect(diagnostics.getByText("list-prefix")).toBeVisible();
    await expect(diagnostics.getByText("The provider denied list prefix.")).toBeVisible();
    await expect(diagnostics.getByText("https://s3.amazonaws.com")).toBeVisible();
    await expect(diagnostics.getByText("us-east-1")).toBeVisible();
    await expect(diagnostics.locator("dd").filter({ hasText: /^403$/u })).toBeVisible();
    await expect(diagnostics.getByText("REQ-E2E-LIST")).toBeVisible();
    await expect(diagnostics.locator("dd").filter({ hasText: /^18 ms$/u })).toBeVisible();
    await expect(diagnostics.locator("dd").filter({ hasText: /^1$/u })).toBeVisible();
    await expect(diagnostics.locator("pre")).toContainText("X-Amz-Signature");
    await expect(diagnostics.locator("pre")).toContainText("[REDACTED]");
    await expect(diagnostics.locator("pre")).not.toContainText("RAW_E2E_SECRET");
    await expectDiagnosticsPanelPixels(page);
    await diagnostics.getByLabel("Verbose logging").check();
    await expect(diagnostics.getByText("Debug log lines are enabled.")).toBeVisible();
    await page.getByLabel("Close diagnostics").click();
    await expect(diagnostics).toHaveCount(0);

    await page.keyboard.press("Control+K");
    await page
      .locator(".palette-results")
      .getByRole("button", { name: "Create Presigned URL" })
      .click();
    const presignDialog = page.getByRole("dialog", { name: "Presigned GET dialog" });
    await expect(presignDialog).toBeVisible();
    await presignDialog.getByLabel("Download filename").fill("manifest.json");
    await presignDialog.getByLabel("Generate presigned URL").click();
    await expect(presignDialog.getByText("900 seconds")).toBeVisible();
    await expect(presignDialog.getByRole("textbox", { name: "Presigned URL" })).toHaveValue(
      "https://signed.example.test/manifest.json",
    );
    await page.keyboard.press("Escape");
    await expect(presignDialog).toHaveCount(0);

    await page.keyboard.press("Control+L");
    await expect(page.getByLabel("Path or S3 URI")).toBeFocused();

    await page.keyboard.press("Control+K");
    await expect(page.getByRole("button", { name: "Download Selection" })).toBeVisible();
    await page.keyboard.press("Escape");

    await manifestObjectRow.click();
    await objectList.focus();
    await page.keyboard.press("Control+D");
    await expect(page.getByRole("heading", { name: "Download" })).toBeVisible();
    await expect(page.getByLabel("Start download")).toBeVisible();
    await page.getByLabel("Start download").click();

    const downloadReport = page
      .locator(".operation-report")
      .filter({ hasText: "Download · queued" });
    await expect(downloadReport).toBeVisible();
    await expect(downloadReport.getByText("Download queued.")).toBeVisible();
    await expect(page.locator(".drawer-header")).toContainText("Download queued.");
    await expectTransferDrawerPixels(page);
    await expect(page.locator(".modal-backdrop")).toHaveCount(0);

    const uploadReports = page.locator(".operation-report").filter({ hasText: "Upload · queued" });
    await page.getByLabel("Upload files or folders").click();
    const pickerUploadDialog = page.getByRole("dialog", { name: "Upload dialog" });
    await expect(pickerUploadDialog).toBeVisible();
    await expect(
      pickerUploadDialog.getByText("/tmp/bucky-e2e-uploads/manifest.json"),
    ).toBeVisible();
    await expect(pickerUploadDialog.getByText("/tmp/bucky-e2e-uploads/site")).toBeVisible();
    await pickerUploadDialog.getByLabel("Start upload").click();
    await expect(uploadReports).toHaveCount(1);
    await expect(uploadReports.first().getByText("Upload queued.")).toBeVisible();

    const sidebar = page.locator(".sidebar");
    await sidebar.evaluate((element) => {
      const data = new DataTransfer();
      data.items.add(new File(["upload"], "drop-upload.txt"));
      element.dispatchEvent(
        new DragEvent("dragover", {
          bubbles: true,
          cancelable: true,
          dataTransfer: data,
        }),
      );
    });
    await expectUploadDragHighlightPixels(page);
    await sidebar.evaluate((element) => {
      const data = new DataTransfer();
      data.items.add(new File(["upload"], "drop-upload.txt"));
      element.dispatchEvent(
        new DragEvent("drop", {
          bubbles: true,
          cancelable: true,
          dataTransfer: data,
        }),
      );
    });
    const uploadDialog = page.getByRole("dialog", { name: "Upload dialog" });
    await expect(uploadDialog).toBeVisible();
    await expect(uploadDialog.getByText("drop-upload.txt")).toBeVisible();
    await expectUploadDialogPixels(uploadDialog);
    await uploadDialog.getByLabel("Start upload").click();
    await expect(uploadReports).toHaveCount(2);
    await expect(uploadReports.first().getByText("Upload queued.")).toBeVisible();
  } finally {
    await app.close();
    await rm(tempDir, { recursive: true, force: true });
  }
});

function stringEnv(): Record<string, string> {
  return Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}

async function visibleBox(locator: Locator, name: string) {
  await expect(locator, `${name} should be visible`).toBeVisible();
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error(`${name} should have a layout box.`);
  }
  return box;
}

async function expectExplorerShellPixels(page: Page): Promise<void> {
  const screenshot = await page.locator(".app-shell").screenshot({ animations: "disabled" });
  const image = decodePng(screenshot);
  const stats = summarizePixels(image);

  expect(image.width).toBeGreaterThanOrEqual(1500);
  expect(image.height).toBeGreaterThanOrEqual(1000);
  expect(stats.total).toBeGreaterThan(1_000_000);
  expect(stats.coarseColors).toBeGreaterThan(35);
  expect(stats.nonWhite / stats.total).toBeGreaterThan(0.04);
  expect(stats.darkText / stats.total).toBeGreaterThan(0.002);
  expect(stats.blueAccent / stats.total).toBeGreaterThan(0.004);
  expect(stats.greenStatus).toBeGreaterThan(20);
  expect(stats.warmFolder).toBeGreaterThan(50);
}

async function expectTabCloseGeometryAndPixels(page: Page): Promise<void> {
  const activeTab = page.locator(".tab.active").first();
  await expect(activeTab).toBeVisible();
  const metrics = await activeTab.evaluate((tab) => {
    const close = tab.querySelector(".tab-close");
    const title = tab.querySelector(".tab-title");
    if (!(close instanceof HTMLElement) || !(title instanceof HTMLElement)) {
      throw new Error("Active tab should expose a title and close button.");
    }
    const tabRect = tab.getBoundingClientRect();
    const closeRect = close.getBoundingClientRect();
    return {
      closeCenterY: closeRect.y + closeRect.height / 2,
      closeHeight: closeRect.height,
      closeRightGap: tabRect.right - closeRect.right,
      closeWidth: closeRect.width,
      tabCenterY: tabRect.y + tabRect.height / 2,
      tabHeight: tabRect.height,
      tabWidth: tabRect.width,
      titleClientHeight: title.clientHeight,
      titleScrollHeight: title.scrollHeight,
      titleScrollWidth: title.scrollWidth,
      titleWidth: title.clientWidth,
    };
  });

  expect(metrics.tabWidth).toBeGreaterThanOrEqual(118);
  expect(metrics.tabHeight).toBeGreaterThanOrEqual(28);
  expect(metrics.closeWidth).toBeGreaterThanOrEqual(24);
  expect(metrics.closeHeight).toBeGreaterThanOrEqual(24);
  expect(Math.abs(metrics.closeCenterY - metrics.tabCenterY)).toBeLessThanOrEqual(1.5);
  expect(metrics.closeRightGap).toBeGreaterThanOrEqual(1);
  expect(metrics.closeRightGap).toBeLessThanOrEqual(4);
  expect(metrics.titleWidth).toBeGreaterThan(40);
  expect(metrics.titleScrollHeight).toBeLessThanOrEqual(metrics.titleClientHeight + 1);
  expect(metrics.titleScrollWidth).toBeGreaterThanOrEqual(metrics.titleWidth);

  const screenshot = await activeTab.screenshot({ animations: "disabled" });
  const image = decodePng(screenshot);
  const stats = summarizePixels(image);

  expect(image.width).toBeGreaterThanOrEqual(118);
  expect(image.height).toBeGreaterThanOrEqual(28);
  expect(stats.total).toBeGreaterThan(3_000);
  expect(stats.coarseColors).toBeGreaterThan(5);
  expect(stats.darkText).toBeGreaterThan(20);
  expect(stats.nonWhite / stats.total).toBeGreaterThan(0.02);
}

async function expectActiveBucketRowPixels(page: Page): Promise<void> {
  const activeBucket = page.getByRole("button", { name: "Open bucket example-backups" });
  await expect(activeBucket).toBeVisible();
  const metrics = await activeBucket.evaluate((element) => ({
    clientHeight: element.clientHeight,
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(metrics.clientWidth).toBeGreaterThanOrEqual(230);
  expect(metrics.clientHeight).toBeGreaterThanOrEqual(44);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);

  const screenshot = await activeBucket.screenshot({ animations: "disabled" });
  const image = decodePng(screenshot);
  const stats = summarizePixels(image);

  expect(image.width).toBeGreaterThanOrEqual(230);
  expect(image.height).toBeGreaterThanOrEqual(44);
  expect(stats.total).toBeGreaterThan(12_000);
  expect(stats.coarseColors).toBeGreaterThan(10);
  expect(stats.nonWhite / stats.total).toBeGreaterThan(0.04);
  expect(stats.darkText).toBeGreaterThan(20);
  expect(stats.blueAccent).toBeGreaterThan(40);
}

async function expectToolbarFilterLayoutAndPixels(page: Page): Promise<void> {
  const toolbar = page.locator(".toolbar").first();
  const filter = page.locator(".bucket-filter");
  await expect(toolbar).toBeVisible();
  await expect(filter).toHaveCount(1);
  await expect(page.getByRole("textbox", { name: "Toolbar filter loaded rows" })).toHaveCount(1);
  await expect(page.getByPlaceholder("Filter loaded rows")).toHaveCount(1);
  const metrics = await toolbar.evaluate((element) => {
    const filterElement = element.querySelector(".bucket-filter");
    const pathbar = element.querySelector(".pathbar");
    if (!(filterElement instanceof HTMLElement) || !(pathbar instanceof HTMLElement)) {
      throw new Error("Toolbar should expose one path bar and one filter control.");
    }
    const toolbarRect = element.getBoundingClientRect();
    const filterRect = filterElement.getBoundingClientRect();
    const pathbarRect = pathbar.getBoundingClientRect();
    return {
      filterHeight: filterRect.height,
      filterRightGap: toolbarRect.right - filterRect.right,
      filterWidth: filterElement.clientWidth,
      pathbarToFilterGap: filterRect.left - pathbarRect.right,
      pathbarWidth: pathbar.clientWidth,
      scrollWidth: element.scrollWidth,
      toolbarWidth: element.clientWidth,
      verticalOffset: Math.abs(filterRect.y - pathbarRect.y),
    };
  });

  expect(metrics.toolbarWidth).toBeGreaterThan(900);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.toolbarWidth + 1);
  expect(metrics.pathbarWidth).toBeGreaterThan(350);
  expect(metrics.filterWidth).toBeGreaterThanOrEqual(300);
  expect(metrics.filterHeight).toBeGreaterThanOrEqual(36);
  expect(metrics.pathbarToFilterGap).toBeGreaterThanOrEqual(8);
  expect(metrics.filterRightGap).toBeGreaterThanOrEqual(0);
  expect(metrics.verticalOffset).toBeLessThanOrEqual(1);

  const screenshot = await filter.screenshot({ animations: "disabled" });
  const image = decodePng(screenshot);
  const stats = summarizePixels(image);

  expect(image.width).toBeGreaterThanOrEqual(300);
  expect(image.height).toBeGreaterThanOrEqual(36);
  expect(stats.total).toBeGreaterThan(10_000);
  expect(stats.coarseColors).toBeGreaterThan(5);
  expect(stats.nonWhite / stats.total).toBeGreaterThan(0.02);
  expect(stats.darkText).toBeGreaterThan(10);
}

async function expectBrowserStatusLayoutAndPixels(page: Page): Promise<void> {
  const statusbar = page.getByLabel("Browser status");
  await expect(statusbar).toBeVisible();
  const metrics = await statusbar.evaluate((element) => {
    const groups = [...element.querySelectorAll(".statusbar-group")];
    const labels = [...element.querySelectorAll(".statusbar-group span")];
    if (groups.length !== 2 || labels.length < 5) {
      throw new Error("Browser status should render primary and context status groups.");
    }
    const rect = element.getBoundingClientRect();
    const first = groups[0]?.getBoundingClientRect();
    const second = groups[1]?.getBoundingClientRect();
    if (!first || !second) {
      throw new Error("Browser status groups should have layout boxes.");
    }
    return {
      groupGap: second.left - first.right,
      height: rect.height,
      labelCount: labels.length,
      scrollWidth: element.scrollWidth,
      text: element.textContent ?? "",
      width: element.clientWidth,
    };
  });

  expect(metrics.width).toBeGreaterThan(700);
  expect(metrics.height).toBeGreaterThanOrEqual(28);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.width + 1);
  expect(metrics.groupGap).toBeGreaterThanOrEqual(8);
  expect(metrics.labelCount).toBeGreaterThanOrEqual(5);
  expect(metrics.text).toContain("5 items");
  expect(metrics.text).toContain("No selection");
  expect(metrics.text).toContain("End of prefix.");
  expect(metrics.text).toContain("Complete");
  expect(metrics.text).toContain("AWS · us-east-1");

  const screenshot = await statusbar.screenshot({ animations: "disabled" });
  const image = decodePng(screenshot);
  const stats = summarizePixels(image);
  let mutedText = 0;
  for (let index = 0; index < image.pixels.length; index += 4) {
    const alpha = image.pixels[index + 3] ?? 255;
    if (alpha < 16) {
      continue;
    }
    const red = image.pixels[index] ?? 0;
    const green = image.pixels[index + 1] ?? 0;
    const blue = image.pixels[index + 2] ?? 0;
    if (red >= 80 && red <= 150 && green >= 85 && green <= 155 && blue >= 95 && blue <= 170) {
      mutedText += 1;
    }
  }

  expect(image.width).toBeGreaterThanOrEqual(700);
  expect(image.height).toBeGreaterThanOrEqual(28);
  expect(stats.total).toBeGreaterThan(20_000);
  expect(stats.coarseColors).toBeGreaterThan(5);
  expect(stats.nonWhite / stats.total).toBeGreaterThan(0.02);
  expect(mutedText).toBeGreaterThan(20);
}

async function expectConnectionDialogPixels(page: Page): Promise<void> {
  const dialog = page.locator(".connection-modal");
  await expect(dialog).toBeVisible();
  const metrics = await dialog.evaluate((element) => {
    const close = element.querySelector(".modal-close");
    if (!(close instanceof HTMLElement)) {
      throw new Error("Connection dialog should expose a close button.");
    }
    const dialogRect = element.getBoundingClientRect();
    const closeRect = close.getBoundingClientRect();
    return {
      clientHeight: element.clientHeight,
      clientWidth: element.clientWidth,
      closeRightGap: dialogRect.right - closeRect.right,
      sectionCount: element.querySelectorAll(".connection-section").length,
      scrollWidth: element.scrollWidth,
    };
  });
  expect(metrics.clientWidth).toBeGreaterThanOrEqual(850);
  expect(metrics.clientHeight).toBeGreaterThanOrEqual(650);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(metrics.closeRightGap).toBeGreaterThanOrEqual(24);
  expect(metrics.closeRightGap).toBeLessThanOrEqual(32);
  expect(metrics.sectionCount).toBeGreaterThanOrEqual(4);

  const screenshot = await dialog.screenshot({ animations: "disabled" });
  const image = decodePng(screenshot);
  const stats = summarizePixels(image);

  expect(image.width).toBeGreaterThanOrEqual(850);
  expect(image.height).toBeGreaterThanOrEqual(650);
  expect(stats.total).toBeGreaterThan(550_000);
  expect(stats.coarseColors).toBeGreaterThan(18);
  expect(stats.nonWhite / stats.total).toBeGreaterThan(0.03);
  expect(stats.darkText / stats.total).toBeGreaterThan(0.001);
  expect(stats.blueAccent).toBeGreaterThan(15);
}

async function expectInspectorResponsivePixels(page: Page): Promise<void> {
  const inspector = page.locator("aside.inspector");
  await expect(inspector).toBeVisible();
  const metrics = await inspector.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(metrics.clientWidth).toBeGreaterThan(300);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);

  const screenshot = await inspector.screenshot({ animations: "disabled" });
  const image = decodePng(screenshot);
  const stats = summarizePixels(image);

  expect(image.width).toBeGreaterThanOrEqual(300);
  expect(image.height).toBeGreaterThanOrEqual(700);
  expect(stats.total).toBeGreaterThan(200_000);
  expect(stats.coarseColors).toBeGreaterThan(18);
  expect(stats.nonWhite / stats.total).toBeGreaterThan(0.015);
  expect(stats.darkText / stats.total).toBeGreaterThan(0.001);
  expect(stats.blueAccent).toBeGreaterThan(30);
}

async function expectPreviewPopoverPixels(page: Page): Promise<void> {
  const screenshot = await page.locator(".preview-popover").screenshot({ animations: "disabled" });
  const image = decodePng(screenshot);
  const stats = summarizePixels(image);

  expect(image.width).toBeGreaterThanOrEqual(900);
  expect(image.height).toBeGreaterThanOrEqual(650);
  expect(stats.total).toBeGreaterThan(500_000);
  expect(stats.coarseColors).toBeGreaterThan(20);
  expect(stats.nonWhite / stats.total).toBeGreaterThan(0.015);
  expect(stats.darkText / stats.total).toBeGreaterThan(0.0005);
  expect(stats.blueAccent).toBeGreaterThan(20);
  expect(stats.warningHighlight).toBeGreaterThan(5);
}

async function expectUploadDragHighlightPixels(page: Page): Promise<void> {
  const panel = page.locator(".browser-panel");
  const colors = await panel.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      background: style.backgroundColor,
      outlineColor: style.outlineColor,
      outlineWidth: style.outlineWidth,
    };
  });
  const background = rgbTriplet(colors.background);
  const outline = rgbTriplet(colors.outlineColor);

  expect(colors.outlineWidth).toBe("2px");
  expect(luminance(background)).toBeLessThan(250);
  expect(outline[2]).toBeGreaterThan(outline[0]);

  const screenshot = await panel.screenshot({ animations: "disabled" });
  const image = decodePng(screenshot);
  const stats = summarizePixels(image);
  expect(stats.total).toBeGreaterThan(350_000);
  expect(stats.coarseColors).toBeGreaterThan(12);
  expect(stats.nonWhite / stats.total).toBeGreaterThan(0.02);
}

async function expectUploadDialogPixels(dialog: Locator): Promise<void> {
  const screenshot = await dialog.screenshot({ animations: "disabled" });
  const image = decodePng(screenshot);
  const stats = summarizePixels(image);

  expect(image.width).toBeGreaterThanOrEqual(360);
  expect(image.height).toBeGreaterThanOrEqual(180);
  expect(stats.total).toBeGreaterThan(60_000);
  expect(stats.coarseColors).toBeGreaterThan(10);
  expect(stats.nonWhite / stats.total).toBeGreaterThan(0.01);
  expect(stats.darkText / stats.total).toBeGreaterThan(0.0005);
}

async function expectRenameFileDialogPixels(dialog: Locator): Promise<void> {
  await expect(dialog).toBeVisible();
  const metrics = await dialog.evaluate((element) => {
    const input = element.querySelector("input");
    const summary = element.querySelector(".rename-file-summary");
    const conflictPolicy = element.querySelector("select");
    const renameButton = element.querySelector("button[aria-label='Rename file']");
    if (
      !(input instanceof HTMLElement) ||
      !(summary instanceof HTMLElement) ||
      !(conflictPolicy instanceof HTMLElement) ||
      !(renameButton instanceof HTMLElement)
    ) {
      throw new Error("Rename dialog should expose summary, input, conflict policy, and action.");
    }
    return {
      buttonHeight: renameButton.clientHeight,
      clientHeight: element.clientHeight,
      clientWidth: element.clientWidth,
      inputHeight: input.clientHeight,
      scrollWidth: element.scrollWidth,
      summaryScrollWidth: summary.scrollWidth,
      summaryWidth: summary.clientWidth,
    };
  });
  expect(metrics.clientWidth).toBeGreaterThanOrEqual(620);
  expect(metrics.clientHeight).toBeGreaterThanOrEqual(250);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(metrics.summaryScrollWidth).toBeLessThanOrEqual(metrics.summaryWidth + 1);
  expect(metrics.inputHeight).toBeGreaterThanOrEqual(36);
  expect(metrics.buttonHeight).toBeGreaterThanOrEqual(20);

  const screenshot = await dialog.screenshot({ animations: "disabled" });
  const image = decodePng(screenshot);
  const stats = summarizePixels(image);

  expect(image.width).toBeGreaterThanOrEqual(620);
  expect(image.height).toBeGreaterThanOrEqual(250);
  expect(stats.total).toBeGreaterThan(150_000);
  expect(stats.coarseColors).toBeGreaterThan(12);
  expect(stats.nonWhite / stats.total).toBeGreaterThan(0.02);
  expect(stats.blueAccent).toBeGreaterThan(10);
}

async function expectPreviewPopoverLayout(page: Page): Promise<void> {
  const popover = page.locator(".preview-popover");
  await expect(popover).toBeVisible();
  const metrics = await popover.evaluate((element) => {
    const header = element.querySelector(".preview-popover-header");
    const body = element.querySelector(".preview-popover-body");
    const find = element.querySelector(".preview-find");
    const close = element.querySelector(".modal-close");
    const title = element.querySelector(".preview-popover-title");
    if (
      !(header instanceof HTMLElement) ||
      !(body instanceof HTMLElement) ||
      !(find instanceof HTMLElement) ||
      !(close instanceof HTMLElement) ||
      !(title instanceof HTMLElement)
    ) {
      throw new Error("Preview popover should expose header, find, close, title, and body.");
    }
    const popoverRect = element.getBoundingClientRect();
    const headerRect = header.getBoundingClientRect();
    const findRect = find.getBoundingClientRect();
    const closeRect = close.getBoundingClientRect();
    const titleRect = title.getBoundingClientRect();
    return {
      bodyClientHeight: body.clientHeight,
      bodyClientWidth: body.clientWidth,
      bodyScrollWidth: body.scrollWidth,
      closeBottomGap: headerRect.bottom - closeRect.bottom,
      closeRightGap: popoverRect.right - closeRect.right,
      closeTopGap: closeRect.top - headerRect.top,
      findRightGap: closeRect.left - findRect.right,
      headerHeight: headerRect.height,
      popoverClientHeight: element.clientHeight,
      popoverClientWidth: element.clientWidth,
      popoverScrollWidth: element.scrollWidth,
      titleClientWidth: title.clientWidth,
      titleScrollWidth: title.scrollWidth,
      titleToFindGap: findRect.left - titleRect.right,
      viewportHeight: window.innerHeight,
      viewportWidth: window.innerWidth,
    };
  });

  expect(metrics.popoverClientWidth).toBeGreaterThanOrEqual(900);
  expect(metrics.popoverClientHeight).toBeGreaterThanOrEqual(650);
  expect(metrics.popoverClientWidth).toBeLessThanOrEqual(metrics.viewportWidth - 60);
  expect(metrics.popoverClientHeight).toBeLessThanOrEqual(metrics.viewportHeight - 60);
  expect(metrics.popoverScrollWidth).toBeLessThanOrEqual(metrics.popoverClientWidth + 1);
  expect(metrics.bodyScrollWidth).toBeLessThanOrEqual(metrics.bodyClientWidth + 1);
  expect(metrics.bodyClientHeight).toBeGreaterThan(500);
  expect(metrics.headerHeight).toBeGreaterThanOrEqual(60);
  expect(metrics.closeTopGap).toBeGreaterThanOrEqual(0);
  expect(metrics.closeBottomGap).toBeGreaterThanOrEqual(0);
  expect(metrics.closeRightGap).toBeGreaterThanOrEqual(8);
  expect(metrics.closeRightGap).toBeLessThanOrEqual(20);
  expect(metrics.titleClientWidth).toBeGreaterThan(250);
  expect(metrics.titleScrollWidth).toBeGreaterThanOrEqual(metrics.titleClientWidth);
  expect(metrics.titleToFindGap).toBeGreaterThanOrEqual(10);
  expect(metrics.findRightGap).toBeGreaterThanOrEqual(10);
}

async function expectContextMenuPixels(page: Page): Promise<void> {
  const menu = page.locator(".context-menu");
  await expect(menu).toBeVisible();
  const metrics = await menu.evaluate((element) => ({
    clientHeight: element.clientHeight,
    clientWidth: element.clientWidth,
    scrollHeight: element.scrollHeight,
    scrollWidth: element.scrollWidth,
  }));
  expect(metrics.clientWidth).toBeGreaterThanOrEqual(170);
  expect(metrics.clientHeight).toBeGreaterThanOrEqual(260);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight + 1);

  const screenshot = await menu.screenshot({ animations: "disabled" });
  const image = decodePng(screenshot);
  const stats = summarizePixels(image);
  let darkPixels = 0;
  let brightPixels = 0;
  for (let index = 0; index < image.pixels.length; index += 4) {
    const alpha = image.pixels[index + 3] ?? 255;
    if (alpha < 16) {
      continue;
    }
    const red = image.pixels[index] ?? 0;
    const green = image.pixels[index + 1] ?? 0;
    const blue = image.pixels[index + 2] ?? 0;
    const light = luminance([red, green, blue]);
    if (light < 90) {
      darkPixels += 1;
    }
    if (light > 135) {
      brightPixels += 1;
    }
  }

  expect(image.width).toBeGreaterThanOrEqual(170);
  expect(image.height).toBeGreaterThanOrEqual(260);
  expect(stats.total).toBeGreaterThan(40_000);
  expect(stats.coarseColors).toBeGreaterThan(10);
  expect(stats.nonWhite / stats.total).toBeGreaterThan(0.85);
  expect(darkPixels / stats.total).toBeGreaterThan(0.35);
  expect(brightPixels).toBeGreaterThan(100);
}

async function expectBucketContextMenuPixels(page: Page): Promise<void> {
  const menu = page.getByRole("menu", { name: "Bucket actions" });
  await expect(menu).toBeVisible();
  const metrics = await menu.evaluate((element) => {
    const buttons = [...element.querySelectorAll("button")];
    const icons = [...element.querySelectorAll("button svg")];
    return {
      buttonCount: buttons.length,
      clientHeight: element.clientHeight,
      clientWidth: element.clientWidth,
      iconHeights: icons.map((icon) => icon.getBoundingClientRect().height),
      iconWidths: icons.map((icon) => icon.getBoundingClientRect().width),
      itemHeights: buttons.map((button) => button.getBoundingClientRect().height),
      scrollHeight: element.scrollHeight,
      scrollWidth: element.scrollWidth,
      textScrollWidths: buttons.map((button) => button.scrollWidth),
      textWidths: buttons.map((button) => button.clientWidth),
    };
  });
  expect(metrics.buttonCount).toBe(4);
  expect(metrics.clientWidth).toBeGreaterThanOrEqual(210);
  expect(metrics.clientHeight).toBeGreaterThanOrEqual(130);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight + 1);
  for (const height of metrics.itemHeights) {
    expect(height).toBeGreaterThanOrEqual(30);
    expect(height).toBeLessThanOrEqual(34);
  }
  for (const width of metrics.iconWidths) {
    expect(width).toBeGreaterThanOrEqual(15);
    expect(width).toBeLessThanOrEqual(17);
  }
  for (const height of metrics.iconHeights) {
    expect(height).toBeGreaterThanOrEqual(15);
    expect(height).toBeLessThanOrEqual(17);
  }
  for (let index = 0; index < metrics.textWidths.length; index += 1) {
    expect(metrics.textScrollWidths[index]).toBeLessThanOrEqual(metrics.textWidths[index]! + 1);
  }

  const screenshot = await menu.screenshot({ animations: "disabled" });
  const image = decodePng(screenshot);
  const stats = summarizePixels(image);
  expect(image.width).toBeGreaterThanOrEqual(210);
  expect(image.height).toBeGreaterThanOrEqual(130);
  expect(stats.total).toBeGreaterThan(27_000);
  expect(stats.coarseColors).toBeGreaterThan(8);
  expect(stats.nonWhite / stats.total).toBeGreaterThan(0.08);
  expect(stats.darkText).toBeGreaterThan(80);
}

async function expectDiagnosticsPanelPixels(page: Page): Promise<void> {
  const panel = page.locator(".diagnostics-panel");
  await expect(panel).toBeVisible();
  const metrics = await panel.evaluate((element) => ({
    clientHeight: element.clientHeight,
    clientWidth: element.clientWidth,
    scrollHeight: element.scrollHeight,
    scrollWidth: element.scrollWidth,
  }));
  expect(metrics.clientWidth).toBeGreaterThanOrEqual(380);
  expect(metrics.clientHeight).toBeGreaterThanOrEqual(500);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight + 1);

  const screenshot = await panel.screenshot({ animations: "disabled" });
  const image = decodePng(screenshot);
  const stats = summarizePixels(image);
  let brightPixels = 0;
  for (let index = 0; index < image.pixels.length; index += 4) {
    const alpha = image.pixels[index + 3] ?? 255;
    if (alpha < 16) {
      continue;
    }
    const red = image.pixels[index] ?? 0;
    const green = image.pixels[index + 1] ?? 0;
    const blue = image.pixels[index + 2] ?? 0;
    if (luminance([red, green, blue]) > 135) {
      brightPixels += 1;
    }
  }

  expect(image.width).toBeGreaterThanOrEqual(380);
  expect(image.height).toBeGreaterThanOrEqual(500);
  expect(stats.total).toBeGreaterThan(250_000);
  expect(stats.coarseColors).toBeGreaterThan(18);
  expect(stats.nonWhite / stats.total).toBeGreaterThan(0.75);
  expect(stats.darkText / stats.total).toBeGreaterThan(0.001);
  expect(brightPixels).toBeGreaterThan(100);
}

async function expectTransferDrawerPixels(page: Page): Promise<void> {
  const drawer = page.locator(".transfer-drawer");
  await expect(drawer).toBeVisible();
  const metrics = await drawer.evaluate((element) => ({
    clientHeight: element.clientHeight,
    clientWidth: element.clientWidth,
    scrollHeight: element.scrollHeight,
    scrollWidth: element.scrollWidth,
  }));
  expect(metrics.clientWidth).toBeGreaterThanOrEqual(1000);
  expect(metrics.clientHeight).toBeGreaterThanOrEqual(100);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);

  const screenshot = await drawer.screenshot({ animations: "disabled" });
  const image = decodePng(screenshot);
  const stats = summarizePixels(image);
  let brightPixels = 0;
  for (let index = 0; index < image.pixels.length; index += 4) {
    const alpha = image.pixels[index + 3] ?? 255;
    if (alpha < 16) {
      continue;
    }
    const red = image.pixels[index] ?? 0;
    const green = image.pixels[index + 1] ?? 0;
    const blue = image.pixels[index + 2] ?? 0;
    if (luminance([red, green, blue]) > 135) {
      brightPixels += 1;
    }
  }

  expect(image.width).toBeGreaterThanOrEqual(1000);
  expect(image.height).toBeGreaterThanOrEqual(100);
  expect(stats.total).toBeGreaterThan(100_000);
  expect(stats.coarseColors).toBeGreaterThan(12);
  expect(stats.nonWhite / stats.total).toBeGreaterThan(0.6);
  expect(brightPixels).toBeGreaterThan(200);
}

async function expectDarkObjectTableHeader(page: Page): Promise<void> {
  const header = page.locator(".object-table thead");
  await expect(header).toBeVisible();
  const colors = await page
    .locator(".object-table thead th")
    .first()
    .evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        background: style.backgroundColor,
        color: style.color,
      };
    });
  const background = rgbTriplet(colors.background);
  const foreground = rgbTriplet(colors.color);

  expect(luminance(background)).toBeLessThan(80);
  expect(luminance(foreground)).toBeGreaterThan(130);

  const screenshot = await header.screenshot({ animations: "disabled" });
  const image = decodePng(screenshot);
  let darkPixels = 0;
  let brightPixels = 0;
  for (let index = 0; index < image.pixels.length; index += 4) {
    const red = image.pixels[index] ?? 0;
    const green = image.pixels[index + 1] ?? 0;
    const blue = image.pixels[index + 2] ?? 0;
    const light = luminance([red, green, blue]);
    if (light < 80) {
      darkPixels += 1;
    }
    if (light > 130) {
      brightPixels += 1;
    }
  }

  expect(darkPixels / (image.width * image.height)).toBeGreaterThan(0.6);
  expect(brightPixels).toBeGreaterThan(20);
}

type DecodedPng = {
  height: number;
  pixels: Uint8Array;
  width: number;
};

function decodePng(buffer: Buffer): DecodedPng {
  const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!pngSignature.every((byte, index) => buffer[index] === byte)) {
    throw new Error("Visual smoke screenshot was not a PNG.");
  }

  let offset = pngSignature.length;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlaceMethod = 0;
  const idatChunks: Buffer[] = [];

  while (offset < buffer.length) {
    const chunkLength = buffer.readUInt32BE(offset);
    const chunkType = buffer.toString("ascii", offset + 4, offset + 8);
    const chunkStart = offset + 8;
    const chunk = buffer.subarray(chunkStart, chunkStart + chunkLength);
    offset = chunkStart + chunkLength + 4;

    if (chunkType === "IHDR") {
      width = chunk.readUInt32BE(0);
      height = chunk.readUInt32BE(4);
      bitDepth = chunk[8] ?? 0;
      colorType = chunk[9] ?? 0;
      interlaceMethod = chunk[12] ?? 0;
    } else if (chunkType === "IDAT") {
      idatChunks.push(chunk);
    } else if (chunkType === "IEND") {
      break;
    }
  }

  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : 0;
  if (width <= 0 || height <= 0 || bitDepth !== 8 || channels === 0 || interlaceMethod !== 0) {
    throw new Error(
      `Unsupported visual smoke PNG format: ${width}x${height}/${bitDepth}/${colorType}.`,
    );
  }

  const stride = width * channels;
  const inflated = inflateSync(Buffer.concat(idatChunks));
  const minimumInflatedLength = (stride + 1) * height;
  if (inflated.length < minimumInflatedLength) {
    throw new Error("Visual smoke PNG data ended before all scanlines were decoded.");
  }

  const pixels = new Uint8Array(width * height * 4);
  const previous = new Uint8Array(stride);
  const current = new Uint8Array(stride);
  let sourceOffset = 0;

  for (let y = 0; y < height; y += 1) {
    const filter = inflated[sourceOffset] ?? 0;
    sourceOffset += 1;
    current.set(inflated.subarray(sourceOffset, sourceOffset + stride));
    sourceOffset += stride;
    unfilterScanline(current, previous, filter, channels);

    for (let x = 0; x < width; x += 1) {
      const sourceIndex = x * channels;
      const targetIndex = (y * width + x) * 4;
      pixels[targetIndex] = current[sourceIndex] ?? 0;
      pixels[targetIndex + 1] = current[sourceIndex + 1] ?? 0;
      pixels[targetIndex + 2] = current[sourceIndex + 2] ?? 0;
      pixels[targetIndex + 3] = channels === 4 ? (current[sourceIndex + 3] ?? 255) : 255;
    }

    previous.set(current);
  }

  return { height, pixels, width };
}

function unfilterScanline(
  scanline: Uint8Array,
  previous: Uint8Array,
  filter: number,
  bytesPerPixel: number,
): void {
  switch (filter) {
    case 0:
      return;
    case 1:
      for (let index = bytesPerPixel; index < scanline.length; index += 1) {
        scanline[index] = byte((scanline[index] ?? 0) + (scanline[index - bytesPerPixel] ?? 0));
      }
      return;
    case 2:
      for (let index = 0; index < scanline.length; index += 1) {
        scanline[index] = byte((scanline[index] ?? 0) + (previous[index] ?? 0));
      }
      return;
    case 3:
      for (let index = 0; index < scanline.length; index += 1) {
        const left = index >= bytesPerPixel ? (scanline[index - bytesPerPixel] ?? 0) : 0;
        const up = previous[index] ?? 0;
        scanline[index] = byte((scanline[index] ?? 0) + Math.floor((left + up) / 2));
      }
      return;
    case 4:
      for (let index = 0; index < scanline.length; index += 1) {
        const left = index >= bytesPerPixel ? (scanline[index - bytesPerPixel] ?? 0) : 0;
        const up = previous[index] ?? 0;
        const upperLeft = index >= bytesPerPixel ? (previous[index - bytesPerPixel] ?? 0) : 0;
        scanline[index] = byte((scanline[index] ?? 0) + paethPredictor(left, up, upperLeft));
      }
      return;
    default:
      throw new Error(`Unsupported visual smoke PNG filter: ${filter}.`);
  }
}

function byte(value: number): number {
  return value % 256;
}

function rgbTriplet(value: string): [number, number, number] {
  const match = value.match(/^rgb\((?<red>\d+),\s*(?<green>\d+),\s*(?<blue>\d+)\)$/u);
  const red = match?.groups?.red;
  const green = match?.groups?.green;
  const blue = match?.groups?.blue;
  if (!red || !green || !blue) {
    throw new Error(`Expected computed rgb() color, got: ${value}`);
  }
  return [Number.parseInt(red, 10), Number.parseInt(green, 10), Number.parseInt(blue, 10)];
}

function luminance([red, green, blue]: [number, number, number]): number {
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function paethPredictor(left: number, up: number, upperLeft: number): number {
  const prediction = left + up - upperLeft;
  const leftDistance = Math.abs(prediction - left);
  const upDistance = Math.abs(prediction - up);
  const upperLeftDistance = Math.abs(prediction - upperLeft);
  if (leftDistance <= upDistance && leftDistance <= upperLeftDistance) {
    return left;
  }
  return upDistance <= upperLeftDistance ? up : upperLeft;
}

type PixelStats = {
  blueAccent: number;
  coarseColors: number;
  darkText: number;
  greenStatus: number;
  nonWhite: number;
  total: number;
  warningHighlight: number;
  warmFolder: number;
};

function summarizePixels(image: DecodedPng): PixelStats {
  const coarseColors = new Set<string>();
  let total = 0;
  let nonWhite = 0;
  let darkText = 0;
  let blueAccent = 0;
  let greenStatus = 0;
  let warmFolder = 0;
  let warningHighlight = 0;

  for (let index = 0; index < image.pixels.length; index += 4) {
    const alpha = image.pixels[index + 3] ?? 255;
    if (alpha < 16) {
      continue;
    }

    const red = image.pixels[index] ?? 0;
    const green = image.pixels[index + 1] ?? 0;
    const blue = image.pixels[index + 2] ?? 0;
    total += 1;
    coarseColors.add(`${Math.floor(red / 16)}:${Math.floor(green / 16)}:${Math.floor(blue / 16)}`);

    if (red < 245 || green < 245 || blue < 245) {
      nonWhite += 1;
    }
    if (red < 100 && green < 110 && blue < 130) {
      darkText += 1;
    }
    if (blue > red + 15 && blue > green + 5 && blue > 120) {
      blueAccent += 1;
    }
    if (green > red * 1.4 && green > blue * 1.4 && green > 110) {
      greenStatus += 1;
    }
    if (red > 170 && green > 110 && green < 210 && blue < 130) {
      warmFolder += 1;
    }
    if (red > 180 && green > 140 && green > blue && red >= green) {
      warningHighlight += 1;
    }
  }

  return {
    blueAccent,
    coarseColors: coarseColors.size,
    darkText,
    greenStatus,
    nonWhite,
    total,
    warningHighlight,
    warmFolder,
  };
}
