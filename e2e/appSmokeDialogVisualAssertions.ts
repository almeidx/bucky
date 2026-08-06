import { expect, type Locator, type Page } from "@playwright/test";
import { decodePng, summarizePixels } from "./visualPixelStats.js";

export async function expectConnectionDialogPixels(dialog: Locator): Promise<void> {
  await expect(dialog).toBeVisible();
  const metrics = await dialog.evaluate((element) => {
    const close = element.querySelector("[data-slot='dialog-close']");
    const submit = element.querySelector("[data-slot='dialog-footer'] button[type='submit']");
    const nativeSelects = [...element.querySelectorAll("[data-slot='native-select']")];
    const scrollViewport = element.querySelector("[data-slot='scroll-area-viewport']");
    if (!(element instanceof HTMLElement)) {
      throw new Error("Connection dialog should be an HTML element.");
    }
    if (!(close instanceof HTMLElement)) {
      throw new Error("Connection dialog should expose a close button.");
    }
    if (!(submit instanceof HTMLElement)) {
      throw new Error("Connection dialog should expose a submit button in its footer.");
    }
    if (!(scrollViewport instanceof HTMLElement)) {
      throw new Error("Connection dialog should expose a scrollable form viewport.");
    }
    const dialogRect = element.getBoundingClientRect();
    const closeRect = close.getBoundingClientRect();
    const submitRect = submit.getBoundingClientRect();
    const style = getComputedStyle(element);
    const scrollViewportStyle = getComputedStyle(scrollViewport);
    const borderRightWidth = Number.parseFloat(style.borderRightWidth) || 0;
    return {
      cancelText: close.textContent?.trim(),
      clientHeight: element.clientHeight,
      clientWidth: element.clientWidth,
      footerActionGap: submitRect.left - closeRect.right,
      nativeSelectCount: nativeSelects.length,
      nativeSelectPaddingRight: nativeSelects.map((select) =>
        Number.parseFloat(getComputedStyle(select).paddingRight),
      ),
      sectionCount: element.querySelectorAll("[data-slot='field-set']").length,
      overflowY: style.overflowY,
      scrollHeight: element.scrollHeight,
      scrollViewportClientHeight: scrollViewport.clientHeight,
      scrollViewportOverflowY: scrollViewportStyle.overflowY,
      scrollViewportScrollHeight: scrollViewport.scrollHeight,
      scrollViewportScrollWidth: scrollViewport.scrollWidth,
      scrollViewportClientWidth: scrollViewport.clientWidth,
      scrollWidth: element.scrollWidth,
      submitRightInset: dialogRect.right - submitRect.right - borderRightWidth,
    };
  });
  expect(metrics.clientWidth).toBeGreaterThanOrEqual(640);
  expect(metrics.clientWidth).toBeLessThanOrEqual(700);
  expect(metrics.clientHeight).toBeGreaterThanOrEqual(650);
  expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight + 1);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(metrics.overflowY).toBe("hidden");
  expect(metrics.scrollViewportScrollHeight).toBeGreaterThan(metrics.scrollViewportClientHeight);
  expect(metrics.scrollViewportScrollWidth).toBeLessThanOrEqual(
    metrics.scrollViewportClientWidth + 1,
  );
  expect(["auto", "scroll"]).toContain(metrics.scrollViewportOverflowY);
  expect(metrics.cancelText).toBe("Cancel");
  expect(metrics.footerActionGap).toBeGreaterThanOrEqual(6);
  expect(metrics.footerActionGap).toBeLessThanOrEqual(12);
  expect(metrics.submitRightInset).toBeGreaterThanOrEqual(14);
  expect(metrics.submitRightInset).toBeLessThanOrEqual(20);
  expect(metrics.nativeSelectCount).toBe(2);
  for (const paddingRight of metrics.nativeSelectPaddingRight) {
    expect(paddingRight).toBeGreaterThanOrEqual(20);
  }
  expect(metrics.sectionCount).toBeGreaterThanOrEqual(4);
  await expectCheckboxGeometry(dialog, 2);

  const screenshot = await dialog.screenshot({ animations: "disabled" });
  const image = decodePng(screenshot);
  const stats = summarizePixels(image);

  expect(image.width).toBeGreaterThanOrEqual(640);
  expect(image.width).toBeLessThanOrEqual(700);
  expect(image.height).toBeGreaterThanOrEqual(650);
  expect(stats.total).toBeGreaterThan(250_000);
  expect(stats.coarseColors).toBeGreaterThan(18);
  expect(stats.nonWhite / stats.total).toBeGreaterThan(0.03);
  expect(stats.darkText / stats.total).toBeGreaterThan(0.001);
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

export async function expectUploadDropHintPixels(page: Page): Promise<void> {
  const hint = page.getByRole("status").filter({ hasText: "Drop files or folders to upload" });
  await expect(hint).toContainText("Drop files or folders to upload");
  const alert = hint.locator("[data-slot='alert']");
  await expect(alert).toBeVisible();

  const screenshot = await alert.screenshot({ animations: "disabled" });
  const image = decodePng(screenshot);
  const stats = summarizePixels(image);
  expect(image.width).toBeGreaterThan(180);
  expect(image.height).toBeGreaterThanOrEqual(28);
  expect(stats.total).toBeGreaterThan(5_000);
  expect(stats.coarseColors).toBeGreaterThan(5);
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
