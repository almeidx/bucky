import { expect, type Locator, type Page } from "@playwright/test";
import { decodePng, summarizePixels } from "./visualPixelStats.js";

export async function visibleBox(locator: Locator, name: string) {
  await expect(locator, `${name} should be visible`).toBeVisible();
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error(`${name} should have a layout box.`);
  }
  return box;
}

export async function expectExplorerShellPixels(page: Page): Promise<void> {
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
  expect(stats.greenStatus).toBeGreaterThan(8);
  expect(stats.warmFolder).toBeGreaterThan(50);
}

export async function expectInspectorResponsivePixels(page: Page): Promise<void> {
  const inspector = page.locator("aside.inspector");
  await expect(inspector).toBeVisible();
  const metrics = await inspector.evaluate((element) => {
    const downloadButton = element.querySelector("button[aria-label='Download']");
    const downloadIcon = downloadButton?.querySelector("svg");
    if (!(downloadButton instanceof HTMLElement) || !(downloadIcon instanceof SVGElement)) {
      throw new Error("Inspector should expose its shadcn download action and icon.");
    }
    const buttonStyle = getComputedStyle(downloadButton);
    const iconStyle = getComputedStyle(downloadIcon);
    return {
      buttonFontSize: Number.parseFloat(buttonStyle.fontSize),
      clientWidth: element.clientWidth,
      iconHeight: Number.parseFloat(iconStyle.height),
      iconWidth: Number.parseFloat(iconStyle.width),
      scrollWidth: element.scrollWidth,
    };
  });
  expect(metrics.buttonFontSize).toBe(12);
  expect(metrics.clientWidth).toBeGreaterThan(300);
  expect(metrics.iconHeight).toBe(14);
  expect(metrics.iconWidth).toBe(14);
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
