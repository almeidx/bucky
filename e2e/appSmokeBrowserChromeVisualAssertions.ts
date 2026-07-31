import { expect, type Page } from "@playwright/test";
import { decodePng, luminance, summarizePixels } from "./visualPixelStats.js";

export async function expectTabStripGeometryAndPixels(page: Page): Promise<void> {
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
  const metrics = {
    closeCenterY: closeRect.y + closeRect.height / 2,
    closeHeight: closeRect.height,
    closeRightGap: tabRect.x + tabRect.width - closeRect.x - closeRect.width,
    closeWidth: closeRect.width,
    tabCenterY: tabRect.y + tabRect.height / 2,
    tabHeight: tabRect.height,
    tabWidth: tabRect.width,
    newTabCenterY: newTabRect.y + newTabRect.height / 2,
    newTabGap: newTabRect.x - tabScrollRect.x - tabScrollRect.width,
    titleClientHeight: titleMetrics.clientHeight,
    titleScrollHeight: titleMetrics.scrollHeight,
    titleScrollWidth: titleMetrics.scrollWidth,
    titleWidth: titleMetrics.clientWidth,
  };

  expect(metrics.tabWidth).toBeGreaterThanOrEqual(118);
  expect(metrics.tabHeight).toBeGreaterThanOrEqual(24);
  expect(metrics.tabHeight).toBeLessThanOrEqual(26);
  expect(metrics.closeWidth).toBeGreaterThanOrEqual(24);
  expect(metrics.closeHeight).toBeGreaterThanOrEqual(24);
  expect(Math.abs(metrics.closeCenterY - metrics.tabCenterY)).toBeLessThanOrEqual(1.5);
  expect(metrics.closeRightGap).toBeGreaterThanOrEqual(0);
  expect(metrics.closeRightGap).toBeLessThanOrEqual(4);
  expect(Math.abs(metrics.newTabCenterY - metrics.tabCenterY)).toBeLessThanOrEqual(2);
  expect(metrics.newTabGap).toBeGreaterThanOrEqual(0);
  expect(metrics.newTabGap).toBeLessThanOrEqual(8);
  expect(metrics.titleWidth).toBeGreaterThan(40);
  expect(metrics.titleScrollHeight).toBeLessThanOrEqual(metrics.titleClientHeight + 1);
  expect(metrics.titleScrollWidth).toBeGreaterThanOrEqual(metrics.titleWidth);

  const screenshot = await activeTab.screenshot({ animations: "disabled" });
  const image = decodePng(screenshot);
  const stats = summarizePixels(image);

  expect(image.width).toBeGreaterThanOrEqual(118);
  expect(image.height).toBeGreaterThanOrEqual(24);
  expect(stats.total).toBeGreaterThan(2_800);
  expect(stats.coarseColors).toBeGreaterThan(5);
  expect(stats.darkText).toBeGreaterThan(20);
  expect(stats.nonWhite / stats.total).toBeGreaterThan(0.02);
}

export async function expectActiveBucketRowPixels(page: Page): Promise<void> {
  const activeBucket = page.getByRole("button", { name: "Open bucket example-backups" });
  await expect(activeBucket).toBeVisible();
  await expect(activeBucket).toHaveAttribute("data-active", "");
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
  expect(stats.total).toBeGreaterThan(11_000);
  expect(stats.coarseColors).toBeGreaterThan(10);
  expect(stats.nonWhite / stats.total).toBeGreaterThan(0.04);
  expect(stats.darkText).toBeGreaterThan(20);
}

export async function expectDarkObjectTableHeader(page: Page): Promise<void> {
  const header = page.locator(".object-table [data-object-table-sort-header] thead");
  await expect(header).toBeVisible();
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
