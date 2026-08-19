/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { connectionId, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("manual bucket command-palette flow", () => {
  installAppTestHooks();

  it("restores focus to the pre-palette workspace control after canceling", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    const pathInput = await screen.findByRole("textbox", { name: "Path or S3 URI" });
    pathInput.focus();

    await user.keyboard("{Control>}k{/Control}");
    await user.type(screen.getByRole("combobox", { name: "Command palette" }), "manual");
    await user.click(screen.getByRole("option", { name: "Add Manual Bucket" }));
    await user.click(await screen.findByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(pathInput).toHaveFocus());
  });

  it("uses a stable workspace fallback when the palette opened from the document body", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    document.body.focus();

    await user.keyboard("{Control>}k{/Control}");
    await user.type(screen.getByRole("combobox", { name: "Command palette" }), "manual");
    await user.click(screen.getByRole("option", { name: "Add Manual Bucket" }));
    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Bucket actions" })).toHaveFocus(),
    );
    expect(document.activeElement).not.toBe(document.body);
  });

  it("pins a manual bucket from the command palette", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.keyboard("{Control>}k{/Control}");
    await user.type(screen.getByRole("combobox", { name: "Command palette" }), "manual");
    await user.click(screen.getByRole("option", { name: "Add Manual Bucket" }));

    expect(await screen.findByRole("dialog", { name: "Manual Bucket" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Command palette" })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Bucket name"), "logs");
    await user.click(screen.getByRole("button", { name: "Save manual bucket" }));

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          id: connectionId,
          pinnedBuckets: ["example-backups", "logs"],
        }),
      ),
    );
    expect(screen.queryByRole("dialog", { name: "Manual Bucket" })).not.toBeInTheDocument();
    expect(await screen.findByLabelText("Open bucket logs")).toBeInTheDocument();
  });
});
