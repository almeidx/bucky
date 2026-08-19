import { expect, type Locator, type Page } from "@playwright/test";

export async function expectConnectionDialogLayout(dialog: Locator): Promise<void> {
  await expect(dialog).toBeVisible();
  const metrics = await dialog.evaluate((element) => {
    const close = element.querySelector("[data-slot='dialog-close']");
    const scrollViewport = element.querySelector("[data-slot='scroll-area-viewport']");
    if (!(element instanceof HTMLElement)) {
      throw new Error("Connection dialog should be an HTML element.");
    }
    if (!(close instanceof HTMLElement)) {
      throw new Error("Connection dialog should expose a close button.");
    }
    if (!(scrollViewport instanceof HTMLElement)) {
      throw new Error("Connection dialog should expose a scrollable form viewport.");
    }
    const style = getComputedStyle(element);
    const scrollViewportStyle = getComputedStyle(scrollViewport);
    return {
      cancelText: close.textContent?.trim(),
      clientHeight: element.clientHeight,
      clientWidth: element.clientWidth,
      nativeSelectCount: element.querySelectorAll("[data-slot='native-select']").length,
      overflowY: style.overflowY,
      scrollHeight: element.scrollHeight,
      scrollViewportClientHeight: scrollViewport.clientHeight,
      scrollViewportClientWidth: scrollViewport.clientWidth,
      scrollViewportOverflowY: scrollViewportStyle.overflowY,
      scrollViewportScrollHeight: scrollViewport.scrollHeight,
      scrollViewportScrollWidth: scrollViewport.scrollWidth,
      scrollWidth: element.scrollWidth,
      sectionCount: element.querySelectorAll("[data-slot='field-set']").length,
    };
  });
  // The dialog itself must not scroll; its form viewport is the only scroller.
  expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight + 1);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(metrics.overflowY).toBe("hidden");
  expect(metrics.scrollViewportScrollHeight).toBeGreaterThan(metrics.scrollViewportClientHeight);
  expect(metrics.scrollViewportScrollWidth).toBeLessThanOrEqual(
    metrics.scrollViewportClientWidth + 1,
  );
  expect(["auto", "scroll"]).toContain(metrics.scrollViewportOverflowY);
  expect(metrics.cancelText).toBe("Cancel");
  expect(metrics.nativeSelectCount).toBe(2);
  expect(metrics.sectionCount).toBeGreaterThanOrEqual(4);
}

export async function expectUploadDropHint(page: Page): Promise<void> {
  const hint = page.getByRole("status").filter({ hasText: "Drop files or folders to upload" });
  await expect(hint).toContainText("Drop files or folders to upload");
  await expect(hint.locator("[data-slot='alert']")).toBeVisible();
}
