import { expect, test } from "@playwright/test";
import { E2E_BOOT_RELEASE_CHANNEL } from "../src/shared/constants.js";
import { launchBuckyE2eApp } from "./electronApp.js";

test("restores the Electron shell from an accessible, stable loading scaffold", async () => {
  const { app, close } = await launchBuckyE2eApp({ BUCKY_E2E_HOLD_BOOT: "1" });
  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 960, height: 640 });
    expect(
      await app.evaluate(({ app, BrowserWindow }) => {
        const window = BrowserWindow.getAllWindows()[0];
        if (!window) {
          throw new Error("Bucky E2E window is unavailable.");
        }
        return {
          applicationActive: process.platform === "darwin" ? app.isActive() : false,
          focusable: window.isFocusable(),
          focused: window.isFocused(),
          visible: window.isVisible(),
        };
      }),
    ).toEqual({
      applicationActive: false,
      focusable: true,
      focused: false,
      visible: process.platform !== "darwin",
    });

    const loadingStatus = page.getByRole("status", { name: "Restoring your workspace" });
    await expect(loadingStatus).toBeVisible();
    await expect(loadingStatus).toHaveAttribute("aria-busy", "true");
    await expect(loadingStatus).toHaveAttribute("aria-live", "polite");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "system");
    await expect(page.locator("html")).toHaveCSS("color-scheme", "light dark");
    await expect(page.locator('[data-slot="boot-placeholder"]')).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    await expect(page.locator('[data-slot="boot-placeholder-sidebar"]')).toBeVisible();
    await expect(page.locator('[data-slot="boot-placeholder-workspace"]')).toBeVisible();

    const loadingStatusBox = await page.locator("[data-boot-loading-status]").boundingBox();
    expect(loadingStatusBox).not.toBeNull();
    expect(loadingStatusBox?.x).toBeGreaterThanOrEqual(256);
    expect((loadingStatusBox?.x ?? 0) + (loadingStatusBox?.width ?? 0)).toBeLessThanOrEqual(960);
    expect(loadingStatusBox?.y).toBeGreaterThanOrEqual(0);
    expect((loadingStatusBox?.y ?? 0) + (loadingStatusBox?.height ?? 0)).toBeLessThanOrEqual(640);
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);

    await app.evaluate(({ BrowserWindow }, channel) => {
      const window = BrowserWindow.getAllWindows()[0];
      if (!window) {
        throw new Error("Bucky E2E window is unavailable.");
      }
      window.webContents.send(channel);
    }, E2E_BOOT_RELEASE_CHANNEL);
    const shell = page.locator('[data-slot="sidebar-wrapper"].app-shell');
    await expect(shell).toBeVisible();
    await expect(loadingStatus).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Toggle Sidebar" })).toBeVisible();
    await expect(page.getByLabel("Object list")).toBeVisible();
    await expect(page.locator(".object-table").getByText("manifest.json").first()).toBeVisible();
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(true);
  } finally {
    await close();
  }
});
