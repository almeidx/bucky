/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("workspace tab strip flow", () => {
  installAppTestHooks();

  it("keeps browser tabs to one visible label line", async () => {
    await renderWithMockApi({ state: { prefix: "configs/" } });

    const tabButton = await screen.findByRole("tab", {
      name: "Activate tab s3://example-backups/configs/",
    });

    expect(tabButton).not.toHaveAttribute("title");
    expect(tabButton).toHaveAttribute("aria-selected", "true");
    expect(tabButton).toHaveAttribute("data-active", "");
    expect(within(tabButton).getByText("example-backups / configs")).toBeInTheDocument();
    expect(tabButton.querySelector("small")).toBeNull();
    expect(screen.getByRole("tablist")).toContainElement(tabButton);
    expect(screen.getByRole("banner").parentElement?.lastElementChild).toHaveAttribute(
      "data-slot",
      "separator",
    );

    const tabControls = tabButton.closest('[data-slot="button-group"]');
    expect(tabControls).toHaveAttribute("aria-label", "s3://example-backups/configs/ tab controls");

    const closeButton = screen.getByRole("button", {
      name: "Close tab s3://example-backups/configs/",
    });
    expect(closeButton.querySelector("svg")).toBeInTheDocument();
  });
});
