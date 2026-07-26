import { expect, test } from "@playwright/test";
import { launchBuckyE2eApp } from "./electronApp.js";

test("keeps dense transfer activity bounded and reachable in a compact workspace", async () => {
  const { app, close } = await launchBuckyE2eApp({ BUCKY_E2E_TRANSFER_STRESS: "1" });

  try {
    const page = await app.firstWindow();
    await expect(page).toHaveTitle("Bucky");
    await expect(page.getByText("manifest.json").first()).toBeVisible();

    const drawer = page.getByRole("region", { name: "Transfers" });
    for (const width of [960, 1280, 1360, 1580]) {
      await page.setViewportSize({ width, height: 640 });
      await expect(page.locator(".content-grid")).toHaveCSS(
        "flex-direction",
        width < 1528 ? "column" : "row",
      );
      const drawerBox = await drawer.boundingBox();
      expect(drawerBox?.height).toBeLessThanOrEqual(145);
      const browserBox = await page.locator(".browser-panel").boundingBox();
      expect(browserBox?.height).toBeGreaterThan(140);
      const activeViewportBox = await drawer
        .locator("[data-slot='scroll-area-viewport']:visible")
        .boundingBox();
      const firstTransferBox = await drawer
        .getByText("active/running-01.bin")
        .locator("xpath=ancestor::*[@data-slot='item'][1]")
        .boundingBox();
      expect(firstTransferBox?.y ?? 0).toBeGreaterThanOrEqual((activeViewportBox?.y ?? 0) - 1);
      expect(
        firstTransferBox ? firstTransferBox.y + firstTransferBox.height : Number.POSITIVE_INFINITY,
      ).toBeLessThanOrEqual(
        activeViewportBox ? activeViewportBox.y + activeViewportBox.height + 1 : 0,
      );
    }
    const diagnosticsBox = await page
      .getByRole("button", { name: "Open diagnostics" })
      .boundingBox();
    const wideDrawerBox = await drawer.boundingBox();
    expect(
      diagnosticsBox ? diagnosticsBox.y + diagnosticsBox.height : Number.POSITIVE_INFINITY,
    ).toBeLessThan(wideDrawerBox?.y ?? 0);
    const activityTabs = drawer.getByRole("tablist", { name: "Transfer activity" });
    const activeTab = activityTabs.getByRole("tab", { name: /Active/u });
    const historyTab = activityTabs.getByRole("tab", { name: /History/u });
    await expect(activeTab).toContainText("6");
    await expect(historyTab).toContainText("10");

    const activeViewport = drawer.locator("[data-slot='scroll-area-viewport']:visible");
    const activeMetrics = await activeViewport.evaluate((element) => ({
      clientHeight: element.clientHeight,
      scrollHeight: element.scrollHeight,
    }));
    expect(activeMetrics.clientHeight).toBeLessThanOrEqual(256);
    expect(activeMetrics.scrollHeight).toBeGreaterThan(activeMetrics.clientHeight);

    await historyTab.click();
    const recentTransfers = drawer.getByRole("button", {
      name: "Toggle recent transfers (8)",
    });
    await recentTransfers.click();
    const lastTransfer = drawer.getByText("history/last-succeeded-12.bin");
    await lastTransfer.scrollIntoViewIfNeeded();
    await expect(lastTransfer).toBeVisible();

    const historyViewport = drawer.locator("[data-slot='scroll-area-viewport']:visible");
    const historyMetrics = await historyViewport.evaluate((element) => ({
      clientHeight: element.clientHeight,
      scrollHeight: element.scrollHeight,
    }));
    expect(historyMetrics.clientHeight).toBeLessThanOrEqual(256);
    expect(historyMetrics.scrollHeight).toBeGreaterThan(historyMetrics.clientHeight);
    await expect(page.getByRole("grid", { name: "Object list" })).toBeVisible();
  } finally {
    await close();
  }
});
