/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import { openCommandPaletteForSelectedManifest } from "./commandPaletteObjectActionsFlowTestHelpers.js";

describe("command palette object mutation flow", () => {
  installAppTestHooks();

  it("opens the rename or move flow from the command palette", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    await openCommandPaletteForSelectedManifest(user);
    await user.click(screen.getByRole("option", { name: "Rename or Move Selection" }));

    expect(await screen.findByRole("heading", { name: "Rename / Move" })).toBeInTheDocument();
    expect(screen.getByLabelText("Destination bucket")).toHaveValue("example-backups");
    expect(screen.getByLabelText("Remote conflict policy")).toHaveValue("cancel");
    expect(screen.getByText(/S3 move is copy followed by delete/u)).toBeInTheDocument();
    expect(screen.queryByLabelText("Typed rename confirmation")).not.toBeInTheDocument();
  });

  it("opens the delete confirmation from the command palette", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    await openCommandPaletteForSelectedManifest(user);
    await user.click(screen.getByRole("option", { name: "Delete Selection" }));

    const dialog = await screen.findByRole("alertdialog", { name: "Delete" });
    expect(within(dialog).getByText("Delete manifest.json?")).toBeInTheDocument();
    expect(within(dialog).getByText("manifest.json")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Confirm delete")).toBeEnabled();
  });
});
