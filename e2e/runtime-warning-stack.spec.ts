import { expect, test, type Locator } from "@playwright/test";
import { launchBuckyE2eApp } from "./electronApp.js";

test("keeps simultaneous runtime and connection warnings accessible and bounded", async () => {
  const { app, close } = await launchBuckyE2eApp({ BUCKY_E2E_WARNING_STACK: "1" });

  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(page).toHaveTitle("Bucky");

    const warningRegion = page.getByRole("region", { name: "Workspace warnings" });
    await expect(warningRegion).toBeVisible();
    await expect(warningRegion.getByRole("alert")).toHaveCount(3);
    await expect(warningRegion.getByRole("alert", { name: "Runtime warning" })).toContainText(
      "desktop integration provider is unavailable",
    );
    await expect(
      warningRegion.getByRole("alert", { name: "TLS verification disabled" }),
    ).toContainText("TLS verification is disabled for this connection.");
    await expect(
      warningRegion.getByRole("alert", { name: "Unencrypted credential transport" }),
    ).toContainText("This endpoint sends credentials over unencrypted HTTP.");
    await expectWarningStackBounds(warningRegion);

    const tlsDismiss = warningRegion.getByRole("button", {
      name: "Dismiss warning: TLS verification is disabled for this connection.",
    });
    await tlsDismiss.focus();
    await page.keyboard.press("Enter");

    await expect(warningRegion.getByRole("alert")).toHaveCount(2);
    await expect(
      warningRegion.getByRole("button", {
        name: "Dismiss warning: This endpoint sends credentials over unencrypted HTTP.",
      }),
    ).toBeFocused();

    await page.setViewportSize({ width: 960, height: 640 });
    await expectWarningStackBounds(warningRegion);

    await page.reload();
    const restoredWarningRegion = page.getByRole("region", { name: "Workspace warnings" });
    await expect(restoredWarningRegion.getByRole("alert")).toHaveCount(3);
    await expectWarningStackBounds(restoredWarningRegion);
  } finally {
    await close();
  }
});

async function expectWarningStackBounds(warningRegion: Locator): Promise<void> {
  const metrics = await warningRegion.evaluate((element) => ({
    clientHeight: element.clientHeight,
    clientWidth: element.clientWidth,
    overflowY: getComputedStyle(element).overflowY,
    scrollHeight: element.scrollHeight,
    scrollWidth: element.scrollWidth,
  }));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(metrics.clientHeight).toBeLessThanOrEqual(192);
  if (metrics.scrollHeight > metrics.clientHeight) {
    expect(metrics.overflowY).toBe("auto");
  }

  const regionBox = await warningRegion.boundingBox();
  expect(regionBox).not.toBeNull();
  for (const alert of await warningRegion.getByRole("alert").all()) {
    await expectAlertActionInsideRegion(alert, regionBox!);
  }
}

async function expectAlertActionInsideRegion(
  alert: Locator,
  regionBox: NonNullable<Awaited<ReturnType<Locator["boundingBox"]>>>,
): Promise<void> {
  const actionBox = await alert.getByRole("button").boundingBox();
  expect(actionBox).not.toBeNull();
  expect(actionBox!.x).toBeGreaterThanOrEqual(regionBox.x);
  expect(actionBox!.x + actionBox!.width).toBeLessThanOrEqual(regionBox.x + regionBox.width + 1);
}
