import { expect, type Page } from "@playwright/test";
import { decodePng, luminance, summarizePixels } from "./visualPixelStats.js";

export async function expectPreviewPopoverPixels(page: Page): Promise<void> {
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

export async function expectPreviewPopoverLayout(page: Page): Promise<void> {
  const popover = page.locator(".preview-popover");
  await expect(popover).toBeVisible();
  const metrics = await popover.evaluate((element) => {
    const header = element.querySelector(".preview-popover-header");
    const body = element.querySelector(".preview-popover-body");
    const find = element.querySelector(".preview-find");
    const close = element.querySelector("[data-slot='button'][aria-label='Dismiss preview']");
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

export async function expectDiagnosticsPanelPixels(page: Page): Promise<void> {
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

export async function expectTransferDrawerPixels(page: Page): Promise<void> {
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
