import { expect, test } from "@playwright/test";
import type { BuckyApi } from "../src/preload/api.js";
import { launchBuckyE2eApp } from "./electronApp.js";

test.setTimeout(60_000);

test("restores a persisted workspace without contradictory loading or stale selection", async () => {
  const { app, close } = await launchBuckyE2eApp({
    BUCKY_E2E_RESTORE_DELAY_MS: "3000",
    BUCKY_E2E_SESSION_RESTORE: "1",
  });

  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 1580, height: 1045 });

    const activeTab = page.getByRole("tab", { name: "Activate tab s3://example-backups/" });
    await expect(activeTab).toBeVisible();
    await expect(activeTab).toHaveAttribute("aria-selected", "true");
    await expect(activeTab).toBeFocused();
    await expect(
      page.getByRole("tab", { name: "Activate tab s3://db-snapshots/nightly/" }),
    ).toBeVisible();

    const browserStatus = page.getByLabel("Browser status");
    await expect(page.getByText("Loading objects", { exact: true })).toBeVisible();
    await expect(browserStatus).toContainText("Loading items");
    await expect(browserStatus).toContainText("Loading");
    await expect(browserStatus).not.toContainText("0 items");
    await expect(browserStatus).not.toContainText("Complete");

    const transferDrawer = page.getByRole("region", { name: "Transfers" });
    await expect(transferDrawer).toContainText("4 in progress · 2 need attention");
    await expect(transferDrawer.getByRole("article", { name: "Download" })).toContainText(
      "1 download needs attention.",
    );

    const objectList = page.getByRole("grid", { name: "Object list" });
    const restoredRow = objectList.getByRole("row").filter({ hasText: "README.md" });
    await expect(restoredRow).toBeVisible();
    await expect(restoredRow).toHaveAttribute("aria-selected", "true");
    await expect(browserStatus).toContainText("1 selected");
    await expect(page.locator("aside.inspector")).toContainText("README.md");

    const persistedSelection = await page.evaluate(async () => {
      const snapshot = await (window as typeof window & { bucky: BuckyApi }).bucky.snapshot();
      return snapshot.state.tabs.find((tab) => tab.id === snapshot.state.activeTabId);
    });
    expect(persistedSelection).toMatchObject({
      selectedKeys: ["README.md"],
      selectedRowIds: ["object:README.md"],
    });

    const refresh = page.getByRole("button", { name: "Refresh objects" });
    await refresh.focus();
    await page.keyboard.press("Enter");

    await expect(refresh).toBeFocused();
    await expect(refresh).toHaveAttribute("aria-busy", "true");
    await expect(refresh).toHaveAttribute("aria-disabled", "true");
    await expect(restoredRow).toBeVisible();
    await expect(restoredRow).toHaveAttribute("aria-selected", "true");
    await expect(browserStatus).toContainText("Refreshing objects.");

    await page.setViewportSize({ width: 960, height: 640 });
    await expect(page.locator(".content-grid")).toHaveCSS("flex-direction", "column");
    await expect(page.getByRole("button", { name: "Refresh objects" })).toHaveCount(1);
    await expect(refresh).toBeFocused();
    await expect(restoredRow).toHaveAttribute("aria-selected", "true");

    await expect(refresh).toHaveAttribute("aria-busy", "false");
    await expect(restoredRow).toBeVisible();
    await expect(restoredRow).toHaveAttribute("aria-selected", "false");
  } finally {
    await close();
  }
});
