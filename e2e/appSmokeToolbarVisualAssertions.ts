import { expect, type Page } from "@playwright/test";
import { decodePng, summarizePixels } from "./visualPixelStats.js";

export async function expectToolbarFilterLayoutAndPixels(page: Page): Promise<void> {
  const toolbar = page.getByRole("toolbar", { name: "Object browser" });
  const filter = page.locator(".bucket-filter");
  await expect(toolbar).toBeVisible();
  await expect(filter).toHaveCount(1);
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
      filterHeight: filterRect.height,
      filterRightGap: toolbarRect.right - filterRect.right,
      filterWidth: filterElement.clientWidth,
      pathbarToFilterGap: filterRect.left - pathbarRect.right,
      pathbarWidth: pathbar.clientWidth,
      scrollWidth: element.scrollWidth,
      toolbarWidth: element.clientWidth,
      verticalOffset: Math.abs(filterRect.y - pathbarRect.y),
    };
  });

  expect(metrics.toolbarWidth).toBeGreaterThan(900);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.toolbarWidth + 1);
  expect(metrics.pathbarWidth).toBeGreaterThan(350);
  expect(metrics.filterWidth).toBeGreaterThanOrEqual(300);
  expect(metrics.filterHeight).toBeGreaterThanOrEqual(28);
  expect(metrics.filterHeight).toBeLessThanOrEqual(30);
  expect(metrics.pathbarToFilterGap).toBeGreaterThanOrEqual(8);
  expect(metrics.filterRightGap).toBeGreaterThanOrEqual(0);
  expect(metrics.verticalOffset).toBeLessThanOrEqual(1);

  const screenshot = await filter.screenshot({ animations: "disabled" });
  const image = decodePng(screenshot);
  const stats = summarizePixels(image);
  let mutedText = 0;
  for (let index = 0; index < image.pixels.length; index += 4) {
    const alpha = image.pixels[index + 3] ?? 255;
    if (alpha < 16) {
      continue;
    }
    const red = image.pixels[index] ?? 0;
    const green = image.pixels[index + 1] ?? 0;
    const blue = image.pixels[index + 2] ?? 0;
    if (red >= 80 && red <= 150 && green >= 85 && green <= 155 && blue >= 95 && blue <= 170) {
      mutedText += 1;
    }
  }

  expect(image.width).toBeGreaterThanOrEqual(300);
  expect(image.height).toBeGreaterThanOrEqual(28);
  expect(stats.total).toBeGreaterThan(8_000);
  expect(stats.coarseColors).toBeGreaterThan(5);
  expect(stats.nonWhite / stats.total).toBeGreaterThan(0.02);
  expect(mutedText).toBeGreaterThan(10);
}

export async function expectBrowserStatusLayoutAndPixels(page: Page): Promise<void> {
  const statusbar = page.getByLabel("Browser status");
  await expect(statusbar).toBeVisible();
  const metrics = await statusbar.evaluate((element) => {
    const groups = [...element.querySelectorAll("[data-slot='item-content']")];
    const descriptions = [...element.querySelectorAll("[data-slot='item-description']")];
    const badges = [...element.querySelectorAll("[data-slot='badge']")];
    const separators = [...element.querySelectorAll("[data-slot='separator']")];
    if (
      groups.length !== 2 ||
      descriptions.length < 3 ||
      badges.length < 2 ||
      separators.length < 3
    ) {
      throw new Error("Browser status should render primary and context status groups.");
    }
    const rect = element.getBoundingClientRect();
    const first = groups[0]?.getBoundingClientRect();
    const second = groups[1]?.getBoundingClientRect();
    if (!first || !second) {
      throw new Error("Browser status groups should have layout boxes.");
    }
    return {
      badgeCount: badges.length,
      descriptionCount: descriptions.length,
      groupGap: second.left - first.right,
      height: rect.height,
      separatorCount: separators.length,
      scrollWidth: element.scrollWidth,
      text: element.textContent ?? "",
      width: element.clientWidth,
    };
  });

  expect(metrics.width).toBeGreaterThan(700);
  expect(metrics.height).toBeGreaterThanOrEqual(28);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.width + 1);
  expect(metrics.groupGap).toBeGreaterThanOrEqual(8);
  expect(metrics.badgeCount).toBeGreaterThanOrEqual(2);
  expect(metrics.descriptionCount).toBeGreaterThanOrEqual(3);
  expect(metrics.separatorCount).toBeGreaterThanOrEqual(3);
  expect(metrics.text).toContain("5 items");
  expect(metrics.text).toContain("No selection");
  expect(metrics.text).toContain("End of prefix.");
  expect(metrics.text).toContain("Complete");
  expect(metrics.text).toContain("AWS · us-east-1");

  const screenshot = await statusbar.screenshot({ animations: "disabled" });
  const image = decodePng(screenshot);
  const stats = summarizePixels(image);
  let mutedText = 0;
  for (let index = 0; index < image.pixels.length; index += 4) {
    const alpha = image.pixels[index + 3] ?? 255;
    if (alpha < 16) {
      continue;
    }
    const red = image.pixels[index] ?? 0;
    const green = image.pixels[index + 1] ?? 0;
    const blue = image.pixels[index + 2] ?? 0;
    if (red >= 80 && red <= 150 && green >= 85 && green <= 155 && blue >= 95 && blue <= 170) {
      mutedText += 1;
    }
  }

  expect(image.width).toBeGreaterThanOrEqual(700);
  expect(image.height).toBeGreaterThanOrEqual(28);
  expect(stats.total).toBeGreaterThan(20_000);
  expect(stats.coarseColors).toBeGreaterThan(5);
  expect(stats.nonWhite / stats.total).toBeGreaterThan(0.02);
  expect(mutedText).toBeGreaterThan(20);
}
