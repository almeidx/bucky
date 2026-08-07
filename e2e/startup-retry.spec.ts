import { expect, test } from "@playwright/test";
import { E2E_STARTUP_RECOVERY_EVENT } from "../src/preload/e2eMockStartup.js";
import { launchBuckyE2eApp } from "./electronApp.js";

test.setTimeout(60_000);

test("explains startup failure and recovers into the shell from the keyboard", async () => {
  const { app, close } = await launchBuckyE2eApp({
    BUCKY_E2E_STARTUP_FAILURE_ONCE: "1",
  });

  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 1200, height: 800 });

    const heading = page.getByRole("heading", { name: "Bucky couldn't start" });
    const alert = page.getByRole("alert");
    const retry = page.getByRole("button", { name: "Retry startup" });
    await expect(heading).toBeVisible();
    await expect(alert).toContainText("The saved application state could not be read from disk.");
    await expect(retry).toBeFocused();

    await page.setViewportSize({ width: 375, height: 700 });
    const panelBounds = await page.locator("[data-slot='card']").boundingBox();
    expect(panelBounds).not.toBeNull();
    expect(panelBounds!.x).toBeGreaterThanOrEqual(16);
    expect(panelBounds!.x + panelBounds!.width).toBeLessThanOrEqual(359);

    await page.setViewportSize({ width: 1200, height: 800 });
    await retry.focus();
    await page.keyboard.press("Enter");

    const retrying = page.getByRole("button", { name: "Retrying…" });
    await expect(retrying).toBeDisabled();
    await expect(retrying).toHaveAttribute("aria-busy", "true");
    await expect(heading).toBeFocused();
    await expect(alert).toContainText("The saved application state could not be read from disk.");

    await page.evaluate((eventName) => {
      document.dispatchEvent(new Event(eventName));
    }, E2E_STARTUP_RECOVERY_EVENT);

    await expect(page.getByLabel("Path or S3 URI")).toBeFocused();
    await expect(page.getByRole("grid", { name: "Object list" })).toBeVisible();
  } finally {
    await close();
  }
});
