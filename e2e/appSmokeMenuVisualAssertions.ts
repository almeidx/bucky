import { expect, type Page } from "@playwright/test";

const VIEWPORT_EDGE_EPSILON = 2;

export async function expectContextMenuFitsItsBox(page: Page): Promise<void> {
  const menu = page.locator('[data-slot="context-menu-content"]:visible');
  await expect(menu).toBeVisible();
  const metrics = await menu.evaluate((element) => ({
    clientHeight: element.clientHeight,
    clientWidth: element.clientWidth,
    scrollHeight: element.scrollHeight,
    scrollWidth: element.scrollWidth,
  }));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight + 1);
}

export async function expectContextMenuInsideViewport(page: Page): Promise<void> {
  const menu = page.getByRole("menu", { name: "Selection actions" });
  await expect(menu).toBeVisible();
  const viewport = page.viewportSize();
  if (!viewport) {
    throw new Error("Expected a configured viewport for the context-menu scenario.");
  }
  // The menu is measurable at the viewport origin for a frame before Floating UI
  // positions it (Base UI parks unpositioned popups there), so poll until the
  // bounds settle inside the viewport instead of sampling a single frame.
  await expect(async () => {
    const bounds = await menu.boundingBox();
    if (!bounds) {
      throw new Error("Expected a visible context menu inside a configured viewport.");
    }
    expect(bounds.x).toBeGreaterThanOrEqual(-VIEWPORT_EDGE_EPSILON);
    expect(bounds.y).toBeGreaterThanOrEqual(-VIEWPORT_EDGE_EPSILON);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width + VIEWPORT_EDGE_EPSILON);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height + VIEWPORT_EDGE_EPSILON);
  }).toPass();
}

export async function expectBucketContextMenuLayout(page: Page): Promise<void> {
  const menu = page.getByRole("menu", { name: /^Bucket actions for / });
  await expect(menu).toBeVisible();
  const metrics = await menu.evaluate((element) => {
    const items = [...element.querySelectorAll('[data-slot="context-menu-item"]')];
    return {
      clientHeight: element.clientHeight,
      clientWidth: element.clientWidth,
      itemCount: items.length,
      scrollHeight: element.scrollHeight,
      scrollWidth: element.scrollWidth,
      textScrollWidths: items.map((item) => item.scrollWidth),
      textWidths: items.map((item) => item.clientWidth),
    };
  });
  expect(metrics.itemCount).toBe(4);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight + 1);
  for (let index = 0; index < metrics.textWidths.length; index += 1) {
    expect(metrics.textScrollWidths[index]).toBeLessThanOrEqual(metrics.textWidths[index]! + 1);
  }
}
