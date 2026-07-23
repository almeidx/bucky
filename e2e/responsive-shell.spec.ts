import { expect, test } from "@playwright/test";
import { verifyResponsiveShellLayout } from "./appSmokeShellScenario.js";
import { launchBuckyE2eApp } from "./electronApp.js";

test("keeps the workspace usable across the supported Electron window widths", async () => {
  const { app, close } = await launchBuckyE2eApp();

  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 1580, height: 1045 });
    await expect(page).toHaveTitle("Bucky");
    await expect(page.getByText("manifest.json").first()).toBeVisible();

    await verifyResponsiveShellLayout(page);
  } finally {
    await close();
  }
});
