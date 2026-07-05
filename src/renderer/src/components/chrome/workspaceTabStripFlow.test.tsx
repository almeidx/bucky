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
    expect(within(tabButton).getByText("example-backups")).toBeInTheDocument();
    expect(tabButton.querySelector("small")).toBeNull();

    const closeIcon = screen
      .getByRole("button", { name: "Close tab example-backups" })
      .querySelector("svg");
    expect(closeIcon).toHaveClass("size-3.5");
  });
});
