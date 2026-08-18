import { expect, test } from "@playwright/test";
import { launchBuckyE2eApp } from "./electronApp.js";

test("guides keyboard and responsive first-run setup without inactive browser chrome", async () => {
  const { app, close } = await launchBuckyE2eApp({ BUCKY_E2E_EMPTY_SHELL: "1" });

  try {
    const page = await app.firstWindow();
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.setViewportSize({ width: 1580, height: 1045 });

    await expect(page.getByLabel("Connection count: 0")).toHaveText("0");
    await expect(page.getByLabel("Bucket count: 0")).toHaveText("0");
    await expect(
      page.locator(".sidebar").getByRole("button", { name: "New connection" }),
    ).toBeVisible();

    const firstRun = page.getByRole("region", { name: "Connect your first storage account" });
    const createConnection = firstRun.getByRole("button", { name: "Create connection" });
    const importConnections = firstRun.getByRole("button", { name: "Import connections" });
    await expect(firstRun).toBeVisible();
    await expect(createConnection).toBeFocused();
    await expect(importConnections).toBeEnabled();
    await expect(page.getByRole("toolbar", { name: "Object browser" })).toHaveCount(0);
    await expect(page.getByRole("grid", { name: "Object list" })).toHaveCount(0);
    await expect(page.locator("aside.inspector")).toHaveCount(0);
    await expect(page.locator(".transfer-drawer")).toHaveCount(0);

    await page.keyboard.press("Tab");
    await expect(importConnections).toBeFocused();
    await page.keyboard.press("Enter");
    const importDialog = page.getByRole("dialog", { name: "New Connection" });
    await expect(importDialog).toBeVisible();
    await expect(importDialog.getByText("No importable connections found.")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(importDialog).toHaveCount(0);
    await expect(importConnections).toBeFocused();

    await createConnection.click();
    const createDialog = page.getByRole("dialog", { name: "New Connection" });
    await expect(createDialog).toBeVisible();
    await expect(createDialog).toHaveAccessibleDescription("Configure a storage connection.");
    await expect(createDialog.getByLabel("Display name")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(createDialog).toHaveCount(0);
    await expect(createConnection).toBeFocused();

    await page.setViewportSize({ width: 960, height: 640 });
    await expect(firstRun).toBeVisible();
    const responsiveMetrics = await firstRun.evaluate((element) => ({
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
    }));
    expect(responsiveMetrics.scrollWidth).toBeLessThanOrEqual(responsiveMetrics.clientWidth + 1);
    await expect(createConnection).toBeVisible();
    await expect(importConnections).toBeVisible();

    await page.setViewportSize({ width: 560, height: 480 });
    await createConnection.click();
    const compactCreateDialog = page.getByRole("dialog", { name: "New Connection" });
    await compactCreateDialog.getByLabel("Display name").fill("First account");
    await compactCreateDialog.getByLabel("Endpoint URL").fill("https://objects.example.test");
    await compactCreateDialog.getByLabel("Region").fill("us-east-1");
    await compactCreateDialog.getByLabel("Access key ID").fill("FIRST_ACCESS");
    await compactCreateDialog.getByRole("textbox", { name: "Secret access key" }).fill("secret");
    await compactCreateDialog.getByRole("button", { name: "Save connection" }).click();
    await expect(compactCreateDialog).toHaveCount(0);
    const sidebarTrigger = page.getByRole("button", { name: "Toggle Sidebar" });
    await expect(sidebarTrigger).toBeFocused();
    await expect(page.getByLabel("Browser status")).toContainText(
      "Connection “First account” saved.",
    );
    expect(pageErrors).toEqual([]);
  } finally {
    await close();
  }
});
