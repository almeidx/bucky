/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import {
  commandPaletteResults,
  expectCommandPaletteClosed,
  openCommandPaletteWithControlK,
} from "./commandPaletteFlowTestHelpers.js";

describe("command palette theme actions flow", () => {
  installAppTestHooks();

  it("shows the current theme and runs direct theme commands by pointer and keyboard", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    const themeInput = await openCommandPaletteWithControlK(user);
    await user.type(themeInput, "Theme");
    const results = commandPaletteResults();
    expect(results.getByRole("option", { name: "Use System Theme" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(results.getByRole("option", { name: "Use System Theme" })).toHaveAttribute(
      "data-checked",
      "true",
    );
    expect(results.getByRole("option", { name: "Use Light Theme" })).not.toHaveAttribute(
      "aria-current",
    );
    await user.click(results.getByRole("option", { name: "Use Dark Theme" }));

    await expectCommandPaletteClosed();
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(window.localStorage.getItem("bucky.themeMode")).toBe("dark");

    const lightThemeInput = await openCommandPaletteWithControlK(user);
    await user.type(lightThemeInput, "Light Theme");
    await user.keyboard("{Enter}");

    await expectCommandPaletteClosed();
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(window.localStorage.getItem("bucky.themeMode")).toBe("light");
  });
});
