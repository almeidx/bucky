/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("workspace tab strip flow", () => {
  installAppTestHooks();

  it("keeps browser tabs to one visible label line", async () => {
    await renderWithMockApi({ state: { prefix: "configs/" } });

    const tabButton = await screen.findByRole("button", {
      name: "Activate tab example-backups",
    });

    expect(tabButton).toHaveAttribute("title", "example-backups · configs/");
    expect(tabButton).toHaveAttribute("aria-current", "page");
    expect(within(tabButton).getByText("example-backups")).toBeInTheDocument();
    expect(tabButton.querySelector("small")).toBeNull();

    const tabControls = tabButton.closest('[data-slot="button-group"]');
    expect(tabControls).toHaveClass("tab", "active");
    expect(tabControls).toHaveAttribute("data-active", "true");

    const closeButton = screen.getByRole("button", { name: "Close tab example-backups" });
    expect(closeButton).toHaveAttribute("data-slot", "button");
    expect(closeButton.querySelector("svg")).toBeInTheDocument();
  });
});
