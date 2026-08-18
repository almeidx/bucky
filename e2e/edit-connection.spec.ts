import { expect, test } from "@playwright/test";
import { launchBuckyE2eApp } from "./electronApp.js";

test("edits saved connection settings without replacing blank credentials", async () => {
  const { app, close } = await launchBuckyE2eApp();

  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.getByText("manifest.json").first().waitFor();

    const editConnection = page.getByRole("button", { name: "Edit active connection" });
    await editConnection.click();
    const dialog = page.getByRole("dialog", { name: "Edit Connection" });
    const saveConnection = dialog.getByRole("button", { name: "Save connection" });
    const provider = dialog.getByLabel("Provider");

    await expect(dialog.getByText("Saved settings", { exact: true })).toBeVisible();
    await expect(saveConnection).toBeDisabled();
    await expect(dialog.getByText(/Leave all credential fields blank/)).toBeVisible();

    await provider.selectOption("cloudflare-r2");
    await expect(dialog.getByLabel("Endpoint URL")).toHaveValue(
      "https://<account-id>.r2.cloudflarestorage.com",
    );
    await expect(dialog.getByLabel("Region")).toHaveValue("auto");
    await expect(dialog.getByLabel("Addressing style")).toHaveValue("path");
    await expect(
      dialog.getByRole("status", { name: "Template application feedback" }),
    ).toContainText("Updated Endpoint URL, Region, and Addressing style.");

    await dialog.getByLabel("Region").fill("eu-custom-1");
    await provider.selectOption("minio");
    await expect(dialog.getByLabel("Endpoint URL")).toHaveValue("https://minio.example.local");
    await expect(dialog.getByLabel("Region")).toHaveValue("eu-custom-1");
    await expect(
      dialog.getByRole("status", { name: "Template application feedback" }),
    ).toContainText("Updated Endpoint URL and Addressing style. Kept Region.");

    await dialog.getByLabel("Pinned buckets").fill("example-backups\nlogs");
    await expect(dialog.getByText("Unsaved edits", { exact: true })).toBeVisible();
    await expect(saveConnection).toBeEnabled();
    await expect(dialog.getByRole("button", { name: "Discard edits" })).toBeVisible();

    await saveConnection.click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText("Connection saved.")).toBeVisible();
    await expect(editConnection).toBeFocused();
    await expect(page.getByText("AKIA...E2E")).toBeVisible();

    await editConnection.click();
    const reopenedDialog = page.getByRole("dialog", { name: "Edit Connection" });
    await expect(reopenedDialog.getByLabel("Provider")).toHaveValue("minio");
    await expect(reopenedDialog.getByLabel("Region")).toHaveValue("eu-custom-1");
    await expect(reopenedDialog.getByLabel("Pinned buckets")).toHaveValue("example-backups\nlogs");
    await expect(reopenedDialog.getByText("Saved settings", { exact: true })).toBeVisible();
  } finally {
    await close();
  }
});

test("restores focus after the edited connection opener leaves the responsive layout", async () => {
  const { app, close } = await launchBuckyE2eApp();

  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.getByText("manifest.json").first().waitFor();

    await page.getByRole("button", { name: "Edit active connection" }).click();
    const dialog = page.getByRole("dialog", { name: "Edit Connection" });
    await dialog.getByLabel("Display name").fill("AWS Work");
    await page.setViewportSize({ width: 320, height: 568 });

    await dialog.getByRole("button", { name: "Discard edits" }).click();

    await expect(dialog).toHaveCount(0);
    await expect(page.locator('[data-slot="sidebar-trigger"]')).toBeFocused();
  } finally {
    await close();
  }
});
