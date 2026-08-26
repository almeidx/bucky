import { expect, type Locator, type Page } from "@playwright/test";

export async function expectPreviewPopoverLayout(popover: Locator): Promise<void> {
  await expect(popover).toBeVisible();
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
    const closeRect = close.getBoundingClientRect();
    return {
      bodyClientWidth: body.clientWidth,
      bodyScrollWidth: body.scrollWidth,
      bodyTop: body.getBoundingClientRect().top,
      closeBottom: closeRect.bottom,
      closeRightGap: popoverRect.right - closeRect.right,
      closeTopGap: closeRect.top - popoverRect.top,
      findTopGap: find.getBoundingClientRect().top - title.getBoundingClientRect().bottom,
      headerBottom: header.getBoundingClientRect().bottom,
      headerTop: header.getBoundingClientRect().top,
      popoverClientHeight: element.clientHeight,
      popoverClientWidth: element.clientWidth,
      popoverScrollWidth: element.scrollWidth,
      resolvedFooterCount: element.querySelectorAll("[data-slot='dialog-footer']").length,
      titleClientWidth: title.clientWidth,
      titleScrollWidth: title.scrollWidth,
      viewportHeight: window.innerHeight,
      viewportWidth: window.innerWidth,
    };
  });

  expect(metrics.popoverClientWidth).toBeLessThanOrEqual(metrics.viewportWidth - 60);
  expect(metrics.popoverClientHeight).toBeLessThanOrEqual(metrics.viewportHeight - 60);
  expect(metrics.popoverScrollWidth).toBeLessThanOrEqual(metrics.popoverClientWidth + 1);
  expect(metrics.bodyScrollWidth).toBeLessThanOrEqual(metrics.bodyClientWidth + 1);
  // Header and body must stack, while the singular close action remains in the reserved corner.
  expect(metrics.bodyTop).toBeGreaterThanOrEqual(metrics.headerBottom - 1);
  expect(metrics.closeBottom).toBeLessThanOrEqual(metrics.headerBottom + 1);
  expect(metrics.closeTopGap).toBeGreaterThanOrEqual(0);
  expect(metrics.closeRightGap).toBeGreaterThanOrEqual(0);
  expect(metrics.findTopGap).toBeGreaterThanOrEqual(0);
  expect(metrics.headerTop).toBeGreaterThanOrEqual(0);
  expect(metrics.resolvedFooterCount).toBe(0);
  expect(metrics.titleScrollWidth).toBeLessThanOrEqual(metrics.titleClientWidth + 1);
}

export async function expectDiagnosticsPanelLayout(panel: Locator): Promise<void> {
  await expect(panel).toBeVisible();
  const metrics = await panel.evaluate((element) => ({
    clientHeight: element.clientHeight,
    clientWidth: element.clientWidth,
    scrollHeight: element.scrollHeight,
    scrollWidth: element.scrollWidth,
  }));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight + 1);
}

export async function expectTransferDrawerLayout(page: Page): Promise<void> {
  const drawer = page.locator(".transfer-drawer");
  await expect(drawer).toBeVisible();
  const metrics = await drawer.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
}
