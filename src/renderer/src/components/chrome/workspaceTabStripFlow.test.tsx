/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("workspace tab strip flow", () => {
  installAppTestHooks();

  it("keeps browser tabs to one visible label line", async () => {
    await renderWithMockApi({ state: { prefix: "configs/" } });

    const tabButton = await screen.findByRole("tab", {
      name: "Activate tab example-backups",
    });

    expect(tabButton).not.toHaveAttribute("title");
    expect(tabButton).toHaveAttribute("aria-selected", "true");
    expect(tabButton).toHaveAttribute("data-active", "");
    expect(within(tabButton).getByText("example-backups")).toBeInTheDocument();
    expect(tabButton.querySelector("small")).toBeNull();
    expect(screen.getByRole("tablist")).toContainElement(tabButton);
    expect(screen.getByRole("banner").parentElement?.lastElementChild).toHaveAttribute(
      "data-slot",
      "separator",
    );

    const tabControls = tabButton.closest('[data-slot="button-group"]');
    expect(tabControls).toHaveAttribute("aria-label", "example-backups tab controls");

    const closeButton = screen.getByRole("button", { name: "Close tab example-backups" });
    expect(closeButton.querySelector("svg")).toBeInTheDocument();
  });
});
