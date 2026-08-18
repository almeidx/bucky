import { expect, test, type Locator, type Page } from "@playwright/test";
import { launchBuckyE2eApp } from "./electronApp.js";

test.setTimeout(60_000);

test("filters, navigates, and closes a populated selection-context command palette", async () => {
  const { app, close } = await launchBuckyE2eApp();

  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 1280, height: 800 });
    await selectManifest(page);

    const objectList = page.getByLabel("Object list");
    await objectList.focus();
    await page.keyboard.press("Control+K");

    const palette = page.getByRole("dialog", { name: "Command palette" });
    const input = palette.getByRole("combobox", { name: "Command palette" });
    const results = palette.getByRole("listbox", { name: "Command results" });
    await expect(input).toBeFocused();
    await expect(input).toHaveAccessibleDescription(/Up and Down Arrow.+Enter.+Escape/u);
    await expect(results.getByText("Workspace", { exact: true })).toBeVisible();
    await expect(results.getByText("Selection", { exact: true })).toBeVisible();
    await expect(
      results.getByRole("option", { name: "Download Selection" }),
    ).toHaveAccessibleDescription("Download the selected items with saved preferences.");

    const initialMetrics = await scrollMetrics(results);
    expect(initialMetrics.scrollHeight).toBeGreaterThan(initialMetrics.clientHeight);
    await page.keyboard.press("End");
    const lastResult = results.getByRole("option").last();
    await expect(lastResult).toHaveAttribute("aria-selected", "true");
    const lastResultId = await lastResult.getAttribute("id");
    if (!lastResultId) {
      throw new Error("Expected the final command result to have an id.");
    }
    await expect(input).toHaveAttribute("aria-activedescendant", lastResultId);
    await expect(input).toBeFocused();
    const endMetrics = await scrollMetrics(results);
    expect(endMetrics.scrollTop).toBeGreaterThan(0);

    await input.fill("selection");
    await expect(results.getByText("Selection", { exact: true })).toBeVisible();
    await expect(results.getByRole("option", { name: "Download Selection" })).toBeVisible();
    await expect(results.getByRole("option")).toHaveCount(5);

    await input.fill("automatic appearance");
    const systemTheme = results.getByRole("option", { name: "Use System Theme" });
    await expect(systemTheme).toHaveAccessibleDescription(
      "Match your operating system appearance.",
    );
    await expect(systemTheme).toHaveAttribute("aria-current", "true");
    await expect(systemTheme).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Enter");
    await expect(palette).toHaveCount(0);

    await objectList.focus();
    await page.keyboard.press("Control+K");
    await expect(page.getByRole("combobox", { name: "Command palette" })).toBeFocused();
    await page.locator("[data-slot='dialog-overlay']").click({ position: { x: 8, y: 8 } });
    await expect(page.getByRole("dialog", { name: "Command palette" })).toHaveCount(0);
    await expect(objectList).toBeFocused();

    const compactViewport = { width: 960, height: 640 };
    const minimumDialogInset = 16;
    const subpixelTolerance = 1;
    await page.setViewportSize(compactViewport);
    await objectList.focus();
    await page.keyboard.press("Control+K");
    const compactPalette = page.getByRole("dialog", { name: "Command palette" });
    await expect(compactPalette).toBeVisible();
    const box = await compactPalette.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(minimumDialogInset - subpixelTolerance);
    expect(box!.x + box!.width).toBeLessThanOrEqual(
      compactViewport.width - minimumDialogInset + subpixelTolerance,
    );
    expect(box!.y + box!.height).toBeLessThanOrEqual(
      compactViewport.height - minimumDialogInset + subpixelTolerance,
    );
  } finally {
    await close();
  }
});

test("limits commands and restores focus in a no-connection shell", async () => {
  const { app, close } = await launchBuckyE2eApp({ BUCKY_E2E_EMPTY_SHELL: "1" });

  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 960, height: 640 });
    const createConnection = page.getByRole("button", { name: "Create connection" });
    await expect(createConnection).toBeFocused();

    await page.keyboard.press("Control+K");
    const palette = page.getByRole("dialog", { name: "Command palette" });
    const input = palette.getByRole("combobox", { name: "Command palette" });
    const results = palette.getByRole("listbox", { name: "Command results" });
    await expect(input).toBeFocused();
    await expect(
      results.getByRole("option", { name: "New Connection" }),
    ).toHaveAccessibleDescription("Add and configure a storage connection.");
    await expect(results.getByText("Selection", { exact: true })).toHaveCount(0);

    await input.fill("download");
    const emptyState = results.locator('[data-slot="command-empty"]');
    await expect(emptyState).toHaveAttribute("aria-live", "polite");
    await expect(emptyState).toContainText("No matching commands");
    await expect(emptyState).toContainText("No results for “download”");
    await expect(results.getByRole("option")).toHaveCount(0);
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(input).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(palette).toHaveCount(0);
    await expect(createConnection).toBeFocused();

    await page.keyboard.press("Control+K");
    const reopenedPalette = page.getByRole("dialog", { name: "Command palette" });
    await reopenedPalette.getByRole("option", { name: "New Connection" }).click();
    const connectionDialog = page.getByRole("dialog", { name: "New Connection" });
    await expect(connectionDialog.getByLabel("Display name")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(connectionDialog).toHaveCount(0);
    await expect(createConnection).toBeFocused();
  } finally {
    await close();
  }
});

async function selectManifest(page: Page): Promise<void> {
  const manifest = page.locator(".object-table").getByText("manifest.json").first();
  await expect(manifest).toBeVisible();
  await manifest.click();
}

async function scrollMetrics(results: Locator): Promise<{
  clientHeight: number;
  scrollHeight: number;
  scrollTop: number;
}> {
  return results.evaluate((element) => ({
    clientHeight: element.clientHeight,
    scrollHeight: element.scrollHeight,
    scrollTop: element.scrollTop,
  }));
}
