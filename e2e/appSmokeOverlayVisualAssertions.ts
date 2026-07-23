import { expect, type Locator, type Page } from "@playwright/test";
import { decodePng, luminance, summarizePixels } from "./visualPixelStats.js";

export async function expectPreviewPopoverPixels(popover: Locator): Promise<void> {
  const screenshot = await popover.screenshot({ animations: "disabled" });
  const image = decodePng(screenshot);
  const stats = summarizePixels(image);

  expect(image.width).toBeGreaterThanOrEqual(900);
  expect(image.height).toBeGreaterThanOrEqual(650);
  expect(stats.total).toBeGreaterThan(500_000);
  expect(stats.coarseColors).toBeGreaterThan(20);
  expect(stats.nonWhite / stats.total).toBeGreaterThan(0.015);
  expect(stats.darkText / stats.total).toBeGreaterThan(0.0005);
  expect(stats.warningHighlight).toBeGreaterThan(5);
}

export async function expectPreviewPopoverLayout(popover: Locator): Promise<void> {
  await expect(popover).toBeVisible();
  await popover.screenshot({ animations: "disabled" });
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
      throw new Error(
        "Preview dialog should expose its stock header, find field, title, body, and close action.",
      );
    }
    const popoverRect = element.getBoundingClientRect();
    const headerRect = header.getBoundingClientRect();
    const findRect = find.getBoundingClientRect();
    const closeRect = close.getBoundingClientRect();
    const titleRect = title.getBoundingClientRect();
    return {
      bodyClientHeight: body.clientHeight,
      bodyClientWidth: body.clientWidth,
      bodyBottom: body.getBoundingClientRect().bottom,
      bodyTop: body.getBoundingClientRect().top,
      bodyScrollWidth: body.scrollWidth,
      closeBottomGap: popoverRect.bottom - closeRect.bottom,
      closeRightGap: popoverRect.right - closeRect.right,
      closeTop: closeRect.top,
      findTopGap: findRect.top - titleRect.bottom,
      findWidth: findRect.width,
      headerBottom: headerRect.bottom,
      headerHeight: headerRect.height,
      popoverClientHeight: element.clientHeight,
      popoverClientWidth: element.clientWidth,
      popoverScrollWidth: element.scrollWidth,
      titleClientWidth: title.clientWidth,
      titleScrollWidth: title.scrollWidth,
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
  expect(metrics.bodyTop).toBeGreaterThanOrEqual(metrics.headerBottom - 1);
  expect(metrics.closeTop).toBeGreaterThanOrEqual(metrics.bodyBottom - 1);
  expect(metrics.closeBottomGap).toBeGreaterThanOrEqual(16);
  expect(metrics.closeBottomGap).toBeLessThanOrEqual(32);
  expect(metrics.closeRightGap).toBeGreaterThanOrEqual(16);
  expect(metrics.closeRightGap).toBeLessThanOrEqual(32);
  expect(metrics.findTopGap).toBeGreaterThanOrEqual(4);
  expect(metrics.findWidth).toBeGreaterThanOrEqual(250);
  expect(metrics.titleClientWidth).toBeGreaterThan(80);
  expect(metrics.titleScrollWidth).toBeGreaterThanOrEqual(metrics.titleClientWidth);
}

export async function expectDiagnosticsPanelPixels(panel: Locator): Promise<void> {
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
