/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { connectionId, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("manual bucket command-palette flow", () => {
  installAppTestHooks();

  it("pins a manual bucket from the command palette", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.keyboard("{Control>}k{/Control}");
    await user.type(screen.getByRole("combobox", { name: "Command palette" }), "manual");
    await user.click(screen.getByRole("option", { name: "Add Manual Bucket" }));

    expect(await screen.findByRole("dialog", { name: "Manual Bucket dialog" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Command palette" })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Manual bucket name"), "logs");
    await user.click(screen.getByRole("button", { name: "Save manual bucket" }));

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          id: connectionId,
          pinnedBuckets: ["example-backups", "logs"],
        }),
      ),
    );
    expect(screen.queryByRole("dialog", { name: "Manual Bucket dialog" })).not.toBeInTheDocument();
    expect(await screen.findByLabelText("Open bucket logs")).toBeInTheDocument();
  });
});
