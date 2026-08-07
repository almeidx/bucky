import { expect, test } from "@playwright/test";
import type { BuckyApi } from "../src/preload/api.js";
import { launchBuckyE2eApp } from "./electronApp.js";

test.setTimeout(60_000);

test("activates restored tabs with keyboard and pointer continuity", async () => {
  const { app, close } = await launchBuckyE2eApp({
    BUCKY_E2E_RESTORE_DELAY_MS: "1000",
    BUCKY_E2E_SESSION_RESTORE: "1",
  });

  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 1440, height: 900 });

    const exampleTab = page.getByRole("tab", {
      name: "Activate tab s3://example-backups/",
    });
    const snapshotsTab = page.getByRole("tab", {
      name: "Activate tab s3://db-snapshots/nightly/",
    });
    await expect(page.getByRole("row").filter({ hasText: "README.md" })).toBeVisible();
    await expect(exampleTab).toBeFocused();

    await page.keyboard.press("ArrowLeft");
    await expect(snapshotsTab).toBeFocused();
    await expect(snapshotsTab).toHaveAttribute("aria-selected", "false");
    await expect(exampleTab).toHaveAttribute("aria-selected", "true");

    await page.keyboard.press("Enter");

    await expect(snapshotsTab).toHaveAttribute("aria-selected", "true");
    await expect(snapshotsTab).toHaveAttribute("aria-busy", "true");
    await expect(snapshotsTab).toBeFocused();
    await expect(
      snapshotsTab.getByRole("status", { name: "Activating tab s3://db-snapshots/nightly/" }),
    ).toBeVisible();
    await expect(page.getByLabel("Browser status")).toContainText("Loading items");
    await expect(page.getByLabel("Browser status")).not.toContainText("5 items");
    await expect(page.getByText("0 / 0", { exact: true })).toBeVisible();
    await expect(page.getByText("Filtering all 5 rows", { exact: true })).toHaveCount(0);
    await expect(page.getByLabel("Path or S3 URI")).toHaveValue("nightly/");
    await expect(page.getByRole("button", { name: "Open bucket db-snapshots" })).toHaveAttribute(
      "data-active",
      "",
    );

    await expect(snapshotsTab).not.toHaveAttribute("aria-busy", "true");
    await expect(page.getByText("No matches in loaded rows", { exact: true })).toBeVisible();
    await expect(snapshotsTab).toBeFocused();

    await exampleTab.click();
    await expect(exampleTab).toHaveAttribute("aria-selected", "true");
    await expect(exampleTab).toHaveAttribute("aria-busy", "true");
    await expect(exampleTab).toBeFocused();
    await expect(page.getByLabel("Browser status")).toContainText("Loading items");
    await expect(page.getByLabel("Path or S3 URI")).toHaveValue("");
    await expect(page.getByRole("button", { name: "Open bucket example-backups" })).toHaveAttribute(
      "data-active",
      "",
    );

    await expect(exampleTab).not.toHaveAttribute("aria-busy", "true");
    await expect(page.getByRole("row").filter({ hasText: "README.md" })).toBeVisible();
    await expect(exampleTab).toBeFocused();

    const persistedActiveTab = await page.evaluate(async () => {
      const snapshot = await (window as typeof window & { bucky: BuckyApi }).bucky.snapshot();
      return snapshot.state.tabs.find((tab) => tab.id === snapshot.state.activeTabId);
    });
    expect(persistedActiveTab).toMatchObject({
      bucket: "example-backups",
      loaded: true,
      prefix: "",
      selectedKeys: [],
      selectedRowIds: [],
    });

    await page.setViewportSize({ width: 960, height: 640 });
    await expect(exampleTab).toBeVisible();
    await expect(exampleTab).toBeFocused();
  } finally {
    await close();
  }
});
