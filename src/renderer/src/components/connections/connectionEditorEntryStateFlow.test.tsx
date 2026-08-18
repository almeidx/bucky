/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import { openActiveConnectionEditor } from "./connectionEditorFlowTestHelpers.js";

describe("connection editor entry state flow", () => {
  installAppTestHooks();

  it("keeps persisted settings distinct from reversible unsaved edits", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    await openActiveConnectionEditor(user);

    const dialog = screen.getByRole("dialog", { name: "Edit Connection" });
    const displayName = screen.getByLabelText("Display name");
    const save = screen.getByRole("button", { name: "Save connection" });
    expect(dialog).toHaveAccessibleDescription(
      "Editing saved AWS S3 settings. Blank credential fields keep the stored secret.",
    );
    expect(screen.getByText("Saved settings").closest("[aria-live='polite']")).toHaveAttribute(
      "aria-atomic",
      "true",
    );
    expect(save).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
    expect(screen.getByRole("note")).toHaveTextContent(
      "Tests saved settings; unsaved edits are excluded.",
    );

    await user.type(displayName, " Work");

    expect(screen.getByText("Unsaved edits")).toBeInTheDocument();
    expect(save).toBeEnabled();
    expect(screen.getByRole("button", { name: "Discard edits" })).toBeEnabled();
    expect(screen.getByRole("note")).toHaveTextContent(
      "Tests saved settings; unsaved edits are excluded.",
    );

    await user.clear(displayName);
    await user.type(displayName, "AWS");

    expect(screen.getByText("Saved settings")).toBeInTheDocument();
    expect(save).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
  });
});
