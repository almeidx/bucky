import { _electron as electron, expect, test, type Locator } from "@playwright/test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import process from "node:process";

test("boots the Electron explorer shell with the preload bridge and renderer", async () => {
  const tempDir = await mkdtemp(join(tmpdir(), "bucky-e2e-"));
  const env: Record<string, string> = {
    ...stringEnv(),
    BUCKY_E2E_MOCK: "1",
    ELECTRON_DISABLE_SECURITY_WARNINGS: "true",
    ELECTRON_OZONE_PLATFORM_HINT: "x11",
    GDK_BACKEND: "x11",
    NODE_ENV: "test",
    XDG_CONFIG_HOME: join(tempDir, "config"),
    XDG_RUNTIME_DIR: join(tempDir, "runtime"),
    XDG_STATE_HOME: join(tempDir, "state"),
  };
  delete env.WAYLAND_DISPLAY;
  const app = await electron.launch({
    args: ["--ozone-platform=x11", resolve(".")],
    env,
  });

  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 1580, height: 1045 });
    await expect(page).toHaveTitle("Bucky");

    await expect(page.getByText("Providers")).toBeVisible();
    await expect(page.getByText("AWS · verified")).toBeVisible();
    await expect(page.getByRole("button", { name: "Open bucket example-backups" })).toBeVisible();
    await expect(page.getByText("manifest.json").first()).toBeVisible();

    const tableBox = await page.locator(".object-table").boundingBox();
    expect(tableBox?.width ?? 0).toBeGreaterThan(500);
    expect(tableBox?.height ?? 0).toBeGreaterThan(200);

    const sidebarBox = await visibleBox(page.locator(".sidebar"), "sidebar");
    const workspaceBox = await visibleBox(page.locator(".workspace"), "workspace");
    const topbarBox = await visibleBox(page.locator(".topbar"), "topbar");
    const contentBox = await visibleBox(page.locator(".content-grid"), "content grid");
    const browserBox = await visibleBox(page.locator(".browser-panel"), "browser panel");
    const inspectorBox = await visibleBox(page.locator("aside.inspector"), "inspector");
    const drawerBox = await visibleBox(page.locator(".transfer-drawer"), "transfer drawer");

    expect(sidebarBox.width).toBeGreaterThan(250);
    expect(sidebarBox.width).toBeLessThan(330);
    expect(workspaceBox.x).toBeGreaterThanOrEqual(sidebarBox.x + sidebarBox.width - 1);
    expect(workspaceBox.width).toBeGreaterThan(1100);
    expect(topbarBox.y).toBeLessThan(contentBox.y);
    expect(contentBox.y).toBeGreaterThanOrEqual(topbarBox.y + topbarBox.height - 1);
    expect(browserBox.width).toBeGreaterThan(700);
    expect(inspectorBox.width).toBeGreaterThan(300);
    expect(browserBox.x + browserBox.width).toBeLessThanOrEqual(inspectorBox.x + 2);
    expect(drawerBox.y).toBeGreaterThanOrEqual(contentBox.y + contentBox.height - 2);
    await expect(page.locator(".modal-backdrop")).toHaveCount(0);

    await page.getByText("manifest.json").first().click();
    await expect(page.getByText("s3://example-backups/manifest.json")).toBeVisible();

    await page.keyboard.press("Control+L");
    await expect(page.getByLabel("Path or S3 URI")).toBeFocused();

    await page.getByText("manifest.json").first().click();
    const inspector = page.locator("aside.inspector");
    await page.keyboard.press("Control+I");
    await expect(inspector).toHaveClass(/collapsed/);
    await page.keyboard.press("Control+I");
    await expect(inspector).not.toHaveClass(/collapsed/);

    await page.keyboard.press("Control+K");
    await expect(page.getByRole("button", { name: "Download Selection" })).toBeVisible();
    await page.keyboard.press("Escape");

    await page.getByText("manifest.json").first().click();
    await page.keyboard.press("Control+D");
    await expect(page.getByRole("heading", { name: "Download" })).toBeVisible();
    await expect(page.getByLabel("Start download")).toBeVisible();
    await page.getByLabel("Start download").click();

    const downloadReport = page
      .locator(".operation-report")
      .filter({ hasText: "Download · queued" });
    await expect(downloadReport).toBeVisible();
    await expect(downloadReport.getByText("Download queued.")).toBeVisible();
    await expect(page.locator(".drawer-header")).toContainText("Download queued.");
    await expect(page.locator(".modal-backdrop")).toHaveCount(0);
  } finally {
    await app.close();
    await rm(tempDir, { recursive: true, force: true });
  }
});

function stringEnv(): Record<string, string> {
  return Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}

async function visibleBox(locator: Locator, name: string) {
  await expect(locator, `${name} should be visible`).toBeVisible();
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error(`${name} should have a layout box.`);
  }
  return box;
}
