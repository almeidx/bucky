/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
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

    await user.click(screen.getByLabelText("Delete"));

    const dialog = await screen.findByRole("dialog", { name: "Delete dialog" });
    expect(within(dialog).getByText("Delete manifest.json?")).toBeInTheDocument();
    expect(within(dialog).getByLabelText("Confirm delete")).toBeInTheDocument();
    await waitFor(() => expect(within(dialog).getByLabelText("Close dialog")).toHaveFocus());

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Delete dialog" })).not.toBeInTheDocument(),
    );
  });

  it("closes app dialogs from backdrop clicks without closing on inside clicks", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Delete"));

    const dialog = await screen.findByRole("dialog", { name: "Delete dialog" });
    const backdrop = document.querySelector("[data-slot='dialog-overlay']");
    expect(backdrop).toBeInstanceOf(HTMLElement);

    fireEvent.mouseDown(dialog);
    expect(screen.getByRole("dialog", { name: "Delete dialog" })).toBeInTheDocument();

    fireEvent.click(backdrop as HTMLElement);

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Delete dialog" })).not.toBeInTheDocument(),
    );
  });
});
