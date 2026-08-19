import { expect, type Page } from "@playwright/test";

export async function expectTabStripGeometry(page: Page): Promise<void> {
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

  const closeCenterY = closeRect.y + closeRect.height / 2;
  const newTabCenterY = newTabRect.y + newTabRect.height / 2;
  const tabCenterY = tabRect.y + tabRect.height / 2;
  const closeRightGap = tabRect.x + tabRect.width - closeRect.x - closeRect.width;

  expect(Math.abs(closeCenterY - tabCenterY)).toBeLessThanOrEqual(1.5);
  expect(Math.abs(newTabCenterY - tabCenterY)).toBeLessThanOrEqual(2);
  expect(closeRightGap).toBeGreaterThanOrEqual(0);
  expect(newTabRect.x - tabScrollRect.x - tabScrollRect.width).toBeGreaterThanOrEqual(0);
  expect(titleMetrics.scrollHeight).toBeLessThanOrEqual(titleMetrics.clientHeight + 1);
}

export async function expectActiveBucketRowLayout(page: Page): Promise<void> {
  const activeBucket = page.getByRole("button", { name: "Open bucket example-backups" });
  await expect(activeBucket).toBeVisible();
  await expect(activeBucket).toHaveAttribute("data-active", "");
  const metrics = await activeBucket.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
}
