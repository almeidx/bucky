import { expect, test } from "@playwright/test";
import { launchBuckyE2eApp } from "./electronApp.js";

test.setTimeout(60_000);

test("keeps object refresh visible, stable, and cancelable across toolbar widths", async () => {
  const { app, close } = await launchBuckyE2eApp({
    BUCKY_E2E_RESTORE_DELAY_MS: "3000",
  });

  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 1580, height: 1045 });

    const objectList = page.getByRole("grid", { name: "Object list" });
    const manifestRow = objectList.getByRole("row").filter({ hasText: "manifest.json" });
    await expect(manifestRow).toBeVisible();
    await manifestRow.click();
    await expect(manifestRow).toHaveAttribute("aria-selected", "true");

    const refresh = page.getByRole("button", { name: "Refresh objects" });
    await refresh.click();
    await refresh.hover();
    await expect(page.locator('[data-slot="tooltip-content"]')).toContainText("Refreshing objects");

    await expect(refresh).toBeFocused();
    await expect(refresh).toHaveAttribute("aria-busy", "true");
    await expect(refresh).toHaveAttribute("aria-disabled", "true");
    await expect(page.locator(".object-table")).toHaveAttribute("aria-busy", "true");
    await expect(manifestRow).toBeVisible();
    await expect(manifestRow).toHaveAttribute("aria-selected", "true");
    await expect(page.getByLabel("Browser status")).toContainText("Refreshing objects.");
    await expect(page.getByRole("button", { name: "Cancel refresh" })).toBeVisible();

    await page.setViewportSize({ width: 1101, height: 760 });
    await expect(page.getByRole("toolbar", { name: "Object browser" })).toHaveAttribute(
      "data-layout",
      "compact",
    );
    await expect(refresh).toBeFocused();
    await expect(page.getByRole("button", { name: "Refresh objects" })).toHaveCount(1);

    await expect(refresh).toHaveAttribute("aria-busy", "false");
    await expect(page.locator(".object-table")).toHaveAttribute("aria-busy", "false");
    await expect(manifestRow).toBeVisible();
    await expect(manifestRow).toHaveAttribute("aria-selected", "false");

    await refresh.focus();
    await page.keyboard.press("Enter");
    const cancelRefresh = page.getByRole("button", { name: "Cancel refresh" });
    await cancelRefresh.click();
    await expect(page.getByLabel("Browser status")).toContainText("Canceling refresh.");
    await expect(manifestRow).toBeVisible();

    await expect(page.getByLabel("Browser status")).toContainText("Refresh canceled.");
    await expect(refresh).toBeFocused();
    await expect(refresh).toHaveAttribute("aria-busy", "false");
    await expect(manifestRow).toBeVisible();
  } finally {
    await close();
  }
});
