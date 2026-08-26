/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  chooseInspectorAction,
  installAppTestHooks,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";

describe("dialog frame flow", () => {
  installAppTestHooks();

  it("exposes app dialogs as modal dialogs and closes them with Escape", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await chooseInspectorAction(user, "Delete object");

    const dialog = await screen.findByRole("alertdialog", { name: "Delete" });
    expect(within(dialog).getByText("Review the captured delete request.")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Confirm delete")).toBeInTheDocument();
    await waitFor(() => expect(within(dialog).getByLabelText("Cancel delete")).toHaveFocus());

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("alertdialog", { name: "Delete" })).not.toBeInTheDocument(),
    );
  });

  it("keeps destructive confirmations open for backdrop and inside clicks", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await chooseInspectorAction(user, "Delete object");

    const dialog = await screen.findByRole("alertdialog", { name: "Delete" });
    const backdrop = document.querySelector("[data-slot='alert-dialog-overlay']");
    expect(backdrop).toBeInstanceOf(HTMLElement);

    fireEvent.mouseDown(dialog);
    expect(screen.getByRole("alertdialog", { name: "Delete" })).toBeInTheDocument();

    fireEvent.click(backdrop as HTMLElement);

    expect(screen.getByRole("alertdialog", { name: "Delete" })).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Cancel delete" }));
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog", { name: "Delete" })).not.toBeInTheDocument(),
    );
  });
});
