/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { connectionId, installAppTestHooks, renderWithMockApi } from "./test/appTestHarness.js";

describe("Bucky renderer", () => {
  installAppTestHooks();

  it("boots into the ready explorer shell and loads selected object details", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await screen.findByText("Connections");
    expect(document.querySelector('[data-slot="sidebar-wrapper"].app-shell')).toBeInstanceOf(
      HTMLElement,
    );
    expect(document.querySelector('main[data-slot="sidebar-inset"]')).toBeInstanceOf(HTMLElement);
    expect(document.querySelector("main.boot")).not.toBeInTheDocument();

    const sidebar = document.querySelector(".sidebar");
    expect(sidebar).toBeInstanceOf(HTMLElement);
    expect(within(sidebar as HTMLElement).getByText("Connections")).toBeInTheDocument();
    expect(screen.getByLabelText("Connection count: 1")).toHaveTextContent("1");
    expect((await screen.findAllByText("example-backups")).length).toBeGreaterThan(0);
    expect(screen.getByLabelText("Bucket count: 1")).toHaveTextContent("1");

    const objectList = screen.getByRole("grid", { name: "Object list" });
    expect(within(objectList).getByText("manifest.json")).toBeInTheDocument();
    expect(within(objectList).getByText("JSON file")).toBeInTheDocument();

    const browserStatus = screen.getByLabelText("Browser status");
    expect(within(browserStatus).getByText("3 items")).toBeInTheDocument();
    expect(within(browserStatus).getByText("No selection")).toBeInTheDocument();

    await user.click(within(objectList).getByText("manifest.json"));

    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        false,
      ),
    );
    expect(within(browserStatus).getByText("1 selected")).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "manifest.json" })).toBeInTheDocument();
  });
});
