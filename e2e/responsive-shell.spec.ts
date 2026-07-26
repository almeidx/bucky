import { expect, test } from "@playwright/test";
import { verifyResponsiveShellLayout } from "./appSmokeShellScenario.js";
import { launchBuckyE2eApp } from "./electronApp.js";

test("keeps the workspace usable across the supported Electron window widths", async () => {
  const { app, close } = await launchBuckyE2eApp();

  try {
    const page = await app.firstWindow();
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await expect(page).toHaveTitle("Bucky");
    await expect(page.getByText("manifest.json").first()).toBeVisible();
    const browserWindow = await app.browserWindow(page);
    const minimumContentSize = await browserWindow.evaluate((window) => {
      const [minimumWidth, minimumHeight] = window.getMinimumSize();
      window.setSize(minimumWidth, minimumHeight);
      return window.getContentSize();
    });
    expect(minimumContentSize[0]).toBeGreaterThanOrEqual(960);
    expect(minimumContentSize[1]).toBeGreaterThanOrEqual(640);
    await page.setViewportSize({ width: 1580, height: 1045 });

    await verifyResponsiveShellLayout(page);

    await page.getByLabel("New tab").click();
    const objectList = page.getByRole("grid", { name: "Object list" });
    await expect(
      page.locator(".browser-panel").getByText("Choose a connection.", { exact: true }).first(),
    ).toBeVisible();
    await expect(objectList.getByText("manifest.json")).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "manifest.json" })).toHaveCount(0);
    expect(pageErrors).toEqual([]);
  } finally {
    await close();
  }
});
