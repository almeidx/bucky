/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
} from "../../../../test/appTestHarness.js";
import { expectStartedDelete } from "./objectDeleteFlowTestHelpers.js";

describe("object delete prefix flow", () => {
  installAppTestHooks();

  it.each(["Enabled", "Suspended"])(
    "shows delete-marker warnings for %s bucket prefix deletes",
    async (versioningStatus) => {
      const { api } = await renderWithMockApi({
        api: { bucketVersioning: vi.fn(async () => versioningStatus) },
      });
      const user = userEvent.setup();

      await user.click(await screen.findByText("configs"));
      await user.click(screen.getByLabelText("Delete"));

      expect(api.bucketVersioning).toHaveBeenCalledWith(connectionId, "example-backups");
      expect(await screen.findByText(/Delete creates a delete marker/u)).toBeInTheDocument();
      expect(screen.getByText(/the total is still being discovered/u)).toBeInTheDocument();
      expect(screen.getByLabelText("Confirm delete")).toBeDisabled();
      await user.type(screen.getByLabelText("Typed delete confirmation"), "wrong/");
      expect(screen.getByLabelText("Confirm delete")).toBeDisabled();
      await user.keyboard("{Enter}");
      expect(api.startDelete).not.toHaveBeenCalled();
      await user.clear(screen.getByLabelText("Typed delete confirmation"));
      await user.type(screen.getByLabelText("Typed delete confirmation"), "configs/");
      expect(screen.getByLabelText("Confirm delete")).toBeEnabled();
      await user.click(screen.getByLabelText("Confirm delete"));

      await expectStartedDelete(api, [], ["configs/"]);
    },
  );

  it("keeps recursive delete typed confirmation empty when versioning detection fails", async () => {
    const { api } = await renderWithMockApi({
      api: { bucketVersioning: vi.fn(async () => Promise.reject(new Error("Versioning denied"))) },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByText("configs"));
    await user.click(screen.getByLabelText("Delete"));

    expect(api.bucketVersioning).toHaveBeenCalledWith(connectionId, "example-backups");
    expect(await screen.findByText(/Type the exact prefix before deleting/u)).toBeInTheDocument();
    expect(screen.queryByText(/Delete creates a delete marker/u)).not.toBeInTheDocument();
    const typedConfirmation = screen.getByLabelText("Typed delete confirmation");
    expect(typedConfirmation).toHaveValue("");
    expect(screen.getByLabelText("Confirm delete")).toBeDisabled();

    await user.type(typedConfirmation, "configs/");
    expect(screen.getByLabelText("Confirm delete")).toBeEnabled();
    await user.keyboard("{Enter}");

    await expectStartedDelete(api, [], ["configs/"]);
  });
});
