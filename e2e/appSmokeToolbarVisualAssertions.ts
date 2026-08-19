import { expect, type Page } from "@playwright/test";

export async function expectToolbarFilterLayout(page: Page): Promise<void> {
  const toolbar = page.getByRole("toolbar", { name: "Object browser" });
  await expect(toolbar).toBeVisible();
  await expect(page.locator(".bucket-filter")).toHaveCount(1);
  await expect(page.getByRole("textbox", { name: "Toolbar filter loaded rows" })).toHaveCount(1);
  await expect(page.getByPlaceholder("Filter loaded rows")).toHaveCount(1);
  const metrics = await toolbar.evaluate((element) => {
    const filterElement = element.querySelector(".bucket-filter");
    const pathbar = element.querySelector("form[aria-label='Path navigation']");
    if (!(filterElement instanceof HTMLElement) || !(pathbar instanceof HTMLElement)) {
      throw new Error("Toolbar should expose one path bar and one filter control.");
    }
    const toolbarRect = element.getBoundingClientRect();
    const filterRect = filterElement.getBoundingClientRect();
    const pathbarRect = pathbar.getBoundingClientRect();
    return {
      filterRightGap: toolbarRect.right - filterRect.right,
      pathbarToFilterGap: filterRect.left - pathbarRect.right,
      scrollWidth: element.scrollWidth,
      toolbarWidth: element.clientWidth,
      verticalOffset: Math.abs(filterRect.y - pathbarRect.y),
    };
  });

  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.toolbarWidth + 1);
  expect(metrics.pathbarToFilterGap).toBeGreaterThanOrEqual(0);
  expect(metrics.filterRightGap).toBeGreaterThanOrEqual(0);
  expect(metrics.verticalOffset).toBeLessThanOrEqual(1);
}

export async function expectBrowserStatusLayout(page: Page): Promise<void> {
  const statusbar = page.getByLabel("Browser status");
  await expect(statusbar).toBeVisible();
  const metrics = await statusbar.evaluate((element) => {
    const groups = [...element.querySelectorAll("[data-slot='item-content']")];
    const first = groups[0]?.getBoundingClientRect();
    const second = groups[1]?.getBoundingClientRect();
    if (groups.length !== 2 || !first || !second) {
      throw new Error("Browser status should render primary and context status groups.");
    }
    return {
      badgeCount: element.querySelectorAll("[data-slot='badge']").length,
      descriptionCount: element.querySelectorAll("[data-slot='item-description']").length,
      groupGap: second.left - first.right,
      scrollWidth: element.scrollWidth,
      separatorCount: element.querySelectorAll("[data-slot='separator']").length,
      text: element.textContent ?? "",
      width: element.clientWidth,
    };
  });

  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.width + 1);
  expect(metrics.groupGap).toBeGreaterThanOrEqual(0);
  expect(metrics.badgeCount).toBeGreaterThanOrEqual(2);
  expect(metrics.descriptionCount).toBeGreaterThanOrEqual(3);
  expect(metrics.separatorCount).toBeGreaterThanOrEqual(3);
  expect(metrics.text).toContain("5 items");
  expect(metrics.text).toContain("No selection");
  expect(metrics.text).toContain("End of prefix.");
  expect(metrics.text).toContain("Complete");
  expect(metrics.text).toContain("AWS · us-east-1");
}
