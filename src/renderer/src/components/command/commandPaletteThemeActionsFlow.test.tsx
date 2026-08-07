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

  it("runs theme commands from the palette", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    const themeInput = await openCommandPaletteWithControlK(user);
    await user.type(themeInput, "Theme");
    await user.click(commandPaletteResults().getByRole("option", { name: "Cycle Theme" }));

    await expectCommandPaletteClosed();
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(window.localStorage.getItem("bucky.themeMode")).toBe("light");
  });
});
