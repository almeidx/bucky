import { expect, type Locator, type Page } from "@playwright/test";

export async function visibleBox(locator: Locator, name: string) {
  await expect(locator, `${name} should be visible`).toBeVisible();
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error(`${name} should have a layout box.`);
  }
  return box;
}

export async function expectInspectorFitsItsColumn(page: Page): Promise<void> {
  const inspector = page.locator("aside.inspector");
  await expect(inspector).toBeVisible();
  const metrics = await inspector.evaluate((element) => ({
    clientWidth: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));
  expect(metrics.clientWidth).toBeGreaterThanOrEqual(280);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
}
