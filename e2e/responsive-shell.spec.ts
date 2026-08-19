import { expect, test, type Page } from "@playwright/test";
import { verifyResponsiveShellLayout } from "./appSmokeShellScenario.js";
import { launchBuckyE2eApp } from "./electronApp.js";

test.setTimeout(60_000);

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

    await verifyBrowserWidthAcrossLayoutTransitions(page);
    await verifyResponsiveBucketActions(page);
    await verifySidebarBreakpointFocusHandoff(page);
    await verifyResponsiveShellLayout(page);
    await verifyReducedMotionPreference(page);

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

async function verifyReducedMotionPreference(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const reducedMotion = await page.getByLabel("New tab").evaluate((button) => {
    const styles = getComputedStyle(button);
    return {
      animationDuration: styles.animationDuration,
      animationIterationCount: styles.animationIterationCount,
      matches: matchMedia("(prefers-reduced-motion: reduce)").matches,
      transitionDuration: styles.transitionDuration,
    };
  });

  expect(reducedMotion.matches).toBe(true);
  expect(cssDurationMilliseconds(reducedMotion.animationDuration)).toBeLessThanOrEqual(0.01);
  expect(reducedMotion.animationIterationCount).toBe("1");
  expect(cssDurationMilliseconds(reducedMotion.transitionDuration)).toBeLessThanOrEqual(0.01);

  await page.setViewportSize({ width: 960, height: 640 });
  await page.locator("[data-slot='sidebar-trigger']").click();
  const navigation = page.getByRole("dialog", { name: "Navigation" });
  const navigationMotion = await navigation.evaluate((element) => {
    const styles = getComputedStyle(element);
    return {
      animationDuration: styles.animationDuration,
      transitionDuration: styles.transitionDuration,
    };
  });
  expect(cssDurationMilliseconds(navigationMotion.animationDuration)).toBeLessThanOrEqual(0.01);
  expect(cssDurationMilliseconds(navigationMotion.transitionDuration)).toBeLessThanOrEqual(0.01);
  await page.keyboard.press("Escape");
  await expect(navigation).toHaveCount(0);
  await page.setViewportSize({ width: 1580, height: 1045 });
}

async function verifyResponsiveBucketActions(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1101, height: 720 });
  const sidebarTrigger = page.locator("[data-slot='sidebar-trigger']");
  const dockedBucket = page.locator('[data-bucket-name="marketplace-assets"]');
  await dockedBucket.focus();
  await page.keyboard.press("Shift+F10");
  const dockedMenu = page.getByRole("menu", {
    name: "Bucket actions for marketplace-assets",
  });
  await expect(dockedMenu).toBeFocused();
  await expect(dockedBucket).toHaveAttribute("aria-expanded", "true");
  await expect(dockedBucket).toHaveAttribute("data-active");
  const dockedMenuBox = await dockedMenu.boundingBox();
  const dockedBucketBox = await dockedBucket.boundingBox();
  expect(dockedMenuBox).not.toBeNull();
  expect(dockedBucketBox).not.toBeNull();
  expect(Math.abs(dockedMenuBox!.y - dockedBucketBox!.y)).toBeLessThan(96);

  await page.keyboard.press("Control+B");
  await page.keyboard.press("Meta+B");
  await expect(dockedMenu).toBeVisible();
  await expect(dockedBucket).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dockedBucket).toBeFocused();
  await expect(dockedBucket).toHaveAttribute("aria-expanded", "false");

  await page.setViewportSize({ width: 960, height: 720 });
  await expect(sidebarTrigger).toBeFocused();
  await sidebarTrigger.click();
  const navigation = page.getByRole("dialog", { name: "Navigation" });
  const overlayBucket = navigation.getByRole("button", {
    name: "Open bucket marketplace-assets",
  });
  await overlayBucket.focus();
  await page.keyboard.press("ContextMenu");
  const overlayMenu = page.getByRole("menu", {
    name: "Bucket actions for marketplace-assets",
  });
  await expect(overlayMenu).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(overlayMenu.getByRole("menuitem", { name: "Open Bucket" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(overlayMenu).toHaveCount(0);
  await expect(navigation).toHaveCount(0);

  await sidebarTrigger.click();
  const activeOverlayBucket = navigation.getByRole("button", {
    name: "Open bucket marketplace-assets",
  });
  await activeOverlayBucket.focus();
  await page.keyboard.press("Shift+F10");
  await expect(
    page.getByRole("menu", { name: "Bucket actions for marketplace-assets" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 1580, height: 1045 });
  await expect(page.getByRole("menu", { name: /^Bucket actions for / })).toHaveCount(0);
  await expect(navigation).toHaveCount(0);
  await expect(sidebarTrigger).toBeFocused();

  await page.setViewportSize({ width: 960, height: 720 });
  await sidebarTrigger.click();
  await expect(page.getByRole("dialog", { name: "Navigation" })).toBeVisible();
  await expect(page.getByRole("menu", { name: /^Bucket actions for / })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1580, height: 1045 });
}

function cssDurationMilliseconds(duration: string): number {
  const value = Number.parseFloat(duration);
  return duration.endsWith("ms") ? value : value * 1_000;
}

async function verifyBrowserWidthAcrossLayoutTransitions(page: Page): Promise<void> {
  const contentGrid = page.locator(".content-grid");
  const browser = page.locator(".browser-panel");
  const compactSort = page.getByRole("button", { name: /Sort objects\. Current sort:/u });
  const wideSort = page.getByRole("button", { name: "Sort by size" });

  await page.setViewportSize({ width: 1280, height: 640 });
  await expect(contentGrid).toHaveCSS("flex-direction", "column");
  await expect(wideSort).toBeVisible();

  await page.setViewportSize({ width: 960, height: 640 });
  await expect(page.locator(".sidebar")).toHaveCount(0);
  await expect(wideSort).toBeVisible();
  await expect(compactSort).toHaveCount(0);

  await page.setViewportSize({ width: 1101, height: 640 });
  await expect(compactSort).toBeVisible();
  await expect(wideSort).toHaveCount(0);

  await page.setViewportSize({ width: 1580, height: 640 });
  await expect(contentGrid).toHaveCSS("flex-direction", "row");
  await expect(wideSort).toBeVisible();
  await expect(compactSort).toHaveCount(0);
  await expect
    .poll(async () => (await browser.boundingBox())?.width ?? 0)
    .toBeGreaterThanOrEqual(895);

  await page.setViewportSize({ width: 1360, height: 640 });
  await expect(contentGrid).toHaveCSS("flex-direction", "column");
  const sidebarTrigger = page.locator("[data-slot='sidebar-trigger']");
  const sidebarState = page.locator("[data-slot='sidebar'][data-state]");
  await sidebarTrigger.click();
  await expect(sidebarState).toHaveAttribute("data-state", "collapsed");
  await expect(contentGrid).toHaveCSS("flex-direction", "row");
  await expect(wideSort).toBeVisible();
  await expect(compactSort).toHaveCount(0);
  await expect
    .poll(async () => (await browser.boundingBox())?.width ?? 0)
    .toBeGreaterThanOrEqual(895);

  await sidebarTrigger.click();
  await expect(sidebarState).toHaveAttribute("data-state", "expanded");
  await expect
    .poll(async () => (await page.locator(".workspace").boundingBox())?.x ?? 0)
    .toBeGreaterThan(250);
  await page.setViewportSize({ width: 1580, height: 1045 });
}

async function verifySidebarBreakpointFocusHandoff(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1580, height: 1045 });
  const sidebarTrigger = page.locator("[data-slot='sidebar-trigger']");
  const dockedBucket = page.getByRole("button", { name: "Open bucket example-backups" });
  await dockedBucket.focus();

  await page.setViewportSize({ width: 960, height: 640 });
  await expect(page.locator(".sidebar")).toHaveCount(0);
  await expect(sidebarTrigger).toBeFocused();

  await sidebarTrigger.click();
  const navigation = page.getByRole("dialog", { name: "Navigation" });
  const overlayBucket = navigation.getByRole("button", { name: "Open bucket example-backups" });
  await overlayBucket.focus();
  await page.setViewportSize({ width: 1580, height: 1045 });

  await expect(navigation).toHaveCount(0);
  await expect(page.locator("[data-workspace-sidebar-surface='docked']")).toBeVisible();
  await expect(sidebarTrigger).toBeFocused();
}
