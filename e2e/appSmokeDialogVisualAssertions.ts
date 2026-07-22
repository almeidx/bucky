import { expect, type Locator, type Page } from "@playwright/test";
import { decodePng, luminance, rgbTriplet, summarizePixels } from "./visualPixelStats.js";

export async function expectConnectionDialogPixels(page: Page): Promise<void> {
  const dialog = page.locator(".connection-modal");
  await expect(dialog).toBeVisible();
  const metrics = await dialog.evaluate((element) => {
    const close = element.querySelector("[data-slot='dialog-close']");
    const nativeSelects = [...element.querySelectorAll("[data-slot='native-select-control']")];
    if (!(element instanceof HTMLElement)) {
      throw new Error("Connection dialog should be an HTML element.");
    }
    if (!(close instanceof HTMLElement)) {
      throw new Error("Connection dialog should expose a close button.");
    }
    const dialogRect = element.getBoundingClientRect();
    const closeRect = close.getBoundingClientRect();
    const style = getComputedStyle(element);
    const borderLeftWidth = Number.parseFloat(style.borderLeftWidth) || 0;
    const borderRightWidth = Number.parseFloat(style.borderRightWidth) || 0;
    const scrollbarGutter = Math.max(
      0,
      element.offsetWidth - element.clientWidth - borderLeftWidth - borderRightWidth,
    );
    return {
      clientHeight: element.clientHeight,
      clientWidth: element.clientWidth,
      closeRightInset: dialogRect.right - closeRect.right - scrollbarGutter - borderRightWidth,
      nativeSelectCount: nativeSelects.length,
      nativeSelectPaddingRight: nativeSelects.map((select) =>
        Number.parseFloat(getComputedStyle(select).paddingRight),
      ),
      sectionCount: element.querySelectorAll(".connection-section").length,
      scrollWidth: element.scrollWidth,
    };
  });
  expect(metrics.clientWidth).toBeGreaterThanOrEqual(850);
  expect(metrics.clientHeight).toBeGreaterThanOrEqual(650);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(metrics.closeRightInset).toBeGreaterThanOrEqual(24);
  expect(metrics.closeRightInset).toBeLessThanOrEqual(32);
  expect(metrics.nativeSelectCount).toBe(2);
  for (const paddingRight of metrics.nativeSelectPaddingRight) {
    expect(paddingRight).toBeGreaterThanOrEqual(32);
  }
  expect(metrics.sectionCount).toBeGreaterThanOrEqual(4);
  await expectCheckboxGeometry(dialog, 2);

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

export async function expectCheckboxGeometry(scope: Locator, expectedCount: number): Promise<void> {
  const metrics = await scope.evaluate((element) =>
    [...element.querySelectorAll("[data-slot='checkbox']")].map((checkbox) => {
      const rect = checkbox.getBoundingClientRect();
      return {
        height: rect.height,
        width: rect.width,
      };
    }),
  );

  expect(metrics).toHaveLength(expectedCount);
  for (const metric of metrics) {
    expect(metric.width).toBeGreaterThanOrEqual(14);
    expect(metric.width).toBeLessThanOrEqual(22);
    expect(metric.height).toBeGreaterThanOrEqual(14);
    expect(metric.height).toBeLessThanOrEqual(22);
  }
}

export async function expectSwitchGeometry(scope: Locator, expectedCount: number): Promise<void> {
  const metrics = await scope.evaluate((element) =>
    [...element.querySelectorAll("[data-slot='switch']")].map((toggle) => {
      const rect = toggle.getBoundingClientRect();
      return {
        height: rect.height,
        width: rect.width,
      };
    }),
  );

  expect(metrics).toHaveLength(expectedCount);
  for (const metric of metrics) {
    expect(metric.width).toBeGreaterThanOrEqual(24);
    expect(metric.width).toBeLessThanOrEqual(32);
    expect(metric.height).toBeGreaterThanOrEqual(14);
    expect(metric.height).toBeLessThanOrEqual(20);
  }
}

export async function expectUploadDragHighlightPixels(page: Page): Promise<void> {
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

export async function expectUploadDialogPixels(dialog: Locator): Promise<void> {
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
