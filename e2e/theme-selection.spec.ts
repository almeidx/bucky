import { expect, test } from "@playwright/test";
import { launchBuckyE2eApp } from "./electronApp.js";

test.setTimeout(60_000);

test("selects, restores, and follows themes across toolbar, compact menu, and palette", async () => {
  const { app, close } = await launchBuckyE2eApp();

  try {
    const page = await app.firstWindow();
    await page.setViewportSize({ width: 1580, height: 1045 });
    await expect(page.getByLabel("Object list")).toBeVisible();

    const systemTheme = page.getByRole("button", { name: "Theme: System" });
    await expect(systemTheme).toContainText("System");
    await systemTheme.focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("menuitemradio", { name: "System" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await expect(page.getByText("Match your operating system")).toHaveClass(/\bsr-only\b/u);
    await expect(page.getByRole("menuitemradio", { name: "System" })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    const lightTheme = page.getByRole("button", { name: "Theme: Light" });
    await expect(lightTheme).toBeFocused();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

    await page.keyboard.press("Control+K");
    await page.getByRole("combobox", { name: "Command palette" }).fill("Dark Theme");
    const darkThemeCommand = page.getByRole("option", { name: "Use Dark Theme" });
    await expect(darkThemeCommand).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await expect(page.locator("html")).toHaveClass(/\bdark\b/u);
    expect(await page.evaluate(() => window.localStorage.getItem("bucky.themeMode"))).toBe("dark");

    await page.reload();
    await expect(page.getByLabel("Object list")).toBeVisible();
    await expect(page.getByRole("button", { name: "Theme: Dark" })).toContainText("Dark");
    await expect(page.locator("html")).toHaveClass(/\bdark\b/u);

    await page.setViewportSize({ width: 820, height: 640 });
    const compactTrigger = page.getByRole("button", { name: "More workspace actions" });
    await expect(compactTrigger).toBeVisible();
    await compactTrigger.click();
    const themeSubmenu = page.getByRole("menuitem", { name: "Theme: Dark" });
    await expect(themeSubmenu).toContainText("Dark");
    await themeSubmenu.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("menuitemradio", { name: "Dark" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await page.getByRole("menuitemradio", { name: "System" }).click();
    await expect(compactTrigger).toBeFocused();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "system");

    await page.emulateMedia({ colorScheme: "dark" });
    await expect(page.locator("html")).toHaveClass(/\bdark\b/u);
    await page.emulateMedia({ colorScheme: "light" });
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/u);

    await page.evaluate(() => window.localStorage.setItem("bucky.themeMode", "contrast"));
    await page.reload();
    await expect(page.getByLabel("Object list")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "system");
    expect(await page.evaluate(() => window.localStorage.getItem("bucky.themeMode"))).toBe(
      "system",
    );
  } finally {
    await close();
  }
});
