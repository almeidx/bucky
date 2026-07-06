/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
  selectManifest,
} from "../../../../test/appTestHarness.js";
import { expectStartedDelete } from "./objectDeleteFlowTestHelpers.js";

describe("object delete object flow", () => {
  installAppTestHooks();

  it("shows delete-marker warnings for versioned single-object deletes", async () => {
    const { api } = await renderWithMockApi({
      api: { bucketVersioning: vi.fn(async () => "Enabled") },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Delete"));

    expect(api.bucketVersioning).toHaveBeenCalledWith(connectionId, "example-backups");
    expect(await screen.findByText(/Delete creates a delete marker/u)).toBeInTheDocument();
    expect(screen.queryByLabelText("Typed delete confirmation")).not.toBeInTheDocument();
    await user.click(screen.getByLabelText("Confirm delete"));

    await expectStartedDelete(api, ["manifest.json"], []);
  });

  it("confirms versioned multi-object deletes with a visible sample", async () => {
    const { api } = await renderWithMockApi({
      api: { bucketVersioning: vi.fn(async () => "Enabled") },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    const objectList = screen.getByLabelText("Object list");
    objectList.focus();
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{Shift>}{ArrowDown}{/Shift}");
    expect(await screen.findByRole("heading", { name: "2 selected" })).toBeInTheDocument();

    await user.click(screen.getByLabelText("Delete"));

    expect(api.bucketVersioning).toHaveBeenCalledWith(connectionId, "example-backups");
    expect(await screen.findByText(/Delete creates a delete marker/u)).toBeInTheDocument();
    const deleteDialog = screen.getByRole("heading", { name: "Delete" }).closest(".dialog-stack");
    expect(deleteDialog).toBeInstanceOf(HTMLElement);
    const deleteDialogView = within(deleteDialog as HTMLElement);
    expect(deleteDialogView.getByText("Delete 2 selected objects?")).toBeInTheDocument();
    expect(deleteDialogView.getByText("manifest.json")).toBeInTheDocument();
    expect(deleteDialogView.getByText("README.md")).toBeInTheDocument();
    expect(screen.queryByLabelText("Typed delete confirmation")).not.toBeInTheDocument();
    await user.click(screen.getByLabelText("Confirm delete"));

    await expectStartedDelete(api, ["manifest.json", "README.md"], []);
  });
});
