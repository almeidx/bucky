import { expect, type Page } from "@playwright/test";
import { decodePng, luminance, rgbTriplet, summarizePixels } from "./visualPixelStats.js";

export async function expectTabCloseGeometryAndPixels(page: Page): Promise<void> {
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

export async function expectActiveBucketRowPixels(page: Page): Promise<void> {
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

export async function expectDarkObjectTableHeader(page: Page): Promise<void> {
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
