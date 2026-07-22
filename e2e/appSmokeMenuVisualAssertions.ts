import { expect, type Page } from "@playwright/test";
import { decodePng, luminance, summarizePixels } from "./visualPixelStats.js";

const VIEWPORT_EDGE_EPSILON = 1;

export async function expectContextMenuPixels(page: Page): Promise<void> {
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

export async function expectContextMenuInsideViewport(page: Page): Promise<void> {
  const menu = page.getByRole("menu", { name: "Selection actions" });
  await expect(menu).toBeVisible();
  const viewport = page.viewportSize();
  const bounds = await menu.boundingBox();

  if (!viewport || !bounds) {
    throw new Error("Expected a visible context menu inside a configured viewport.");
  }
  expect(bounds.x).toBeGreaterThanOrEqual(-VIEWPORT_EDGE_EPSILON);
  expect(bounds.y).toBeGreaterThanOrEqual(-VIEWPORT_EDGE_EPSILON);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width + VIEWPORT_EDGE_EPSILON);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height + VIEWPORT_EDGE_EPSILON);
}

export async function expectBucketContextMenuPixels(page: Page): Promise<void> {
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
