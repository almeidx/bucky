/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { deferred, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import { openActiveConnectionEditor, saveConnection } from "./connectionEditorFlowTestHelpers.js";

describe("connection dialog pending dismissal flow", () => {
  installAppTestHooks();

  it("blocks Escape and backdrop dismissal while saving, then restores idle dismissal and focus", async () => {
    type SaveResult = Awaited<ReturnType<BuckyApi["updateConnection"]>>;
    const save = deferred<SaveResult>();
    const updateConnection = vi.fn(() => save.promise);
    await renderWithMockApi({ api: { updateConnection } });
    const user = userEvent.setup();
    const editConnection = await screen.findByRole("button", { name: "Edit active connection" });

    await openActiveConnectionEditor(user);
    await user.type(screen.getByLabelText("Display name"), " Work");
    await saveConnection(user);

    const dialog = await screen.findByRole("dialog", { name: "Edit Connection" });
    const displayName = within(dialog).getByLabelText("Display name");
    const skipTlsVerification = within(dialog).getByRole("checkbox", {
      name: "Skip TLS verification",
    });
    expect(within(dialog).queryByRole("button", { name: "Close dialog" })).not.toBeInTheDocument();
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "Saving connection" })).toBeDisabled(),
    );
    expect(within(dialog).getByRole("button", { name: "Discard edits" })).toBeDisabled();
    expect(dialog.querySelector("form")).toHaveAttribute("aria-busy", "true");
    expect(displayName).toBeDisabled();
    expect(skipTlsVerification).toHaveAttribute("aria-disabled", "true");
    expect(skipTlsVerification).toHaveAttribute("tabindex", "-1");

    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: "Edit Connection" })).toBeInTheDocument();

    await user.click(dialogOverlay("dialog-overlay"));
    expect(screen.getByRole("dialog", { name: "Edit Connection" })).toBeInTheDocument();

    await act(async () => {
      save.reject(new Error("Save failed."));
    });
    const saveButton = within(dialog).getByRole("button", { name: "Save connection" });
    await waitFor(() => expect(saveButton).toBeEnabled());
    await waitFor(() => expect(saveButton).toHaveFocus());
    expect(dialog.querySelector("form")).toHaveAttribute("aria-busy", "false");
    expect(displayName).toBeEnabled();
    expect(skipTlsVerification).not.toHaveAttribute("aria-disabled");
    expect(skipTlsVerification).toHaveAttribute("tabindex", "0");
    expect(await within(dialog).findByRole("alert", { name: "Action failed" })).toHaveTextContent(
      "Connection save failed: Save failed.",
    );

    await user.click(within(dialog).getByRole("button", { name: "Discard edits" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Edit Connection" })).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(editConnection).toHaveFocus());
  });

  it("blocks Escape and backdrop dismissal while testing, then restores idle dismissal and focus", async () => {
    type TestResult = Awaited<ReturnType<BuckyApi["testConnection"]>>;
    const test = deferred<TestResult>();
    const testConnection = vi.fn(() => test.promise);
    await renderWithMockApi({ api: { testConnection } });
    const user = userEvent.setup();
    const editConnection = await screen.findByRole("button", { name: "Edit active connection" });

    await openActiveConnectionEditor(user);
    await user.click(screen.getByRole("button", { name: "Test connection" }));

    const dialog = await screen.findByRole("dialog", { name: "Edit Connection" });
    const customCaBundlePath = within(dialog).getByLabelText("Custom CA bundle path");
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "Testing connection" })).toBeDisabled(),
    );
    expect(dialog.querySelector("form")).toHaveAttribute("aria-busy", "true");
    expect(customCaBundlePath).toBeDisabled();

    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog", { name: "Edit Connection" })).toBeInTheDocument();

    await user.click(dialogOverlay("dialog-overlay"));
    expect(screen.getByRole("dialog", { name: "Edit Connection" })).toBeInTheDocument();

    await act(async () => {
      test.reject(new Error("Test failed."));
    });
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "Test connection" })).toBeEnabled(),
    );
    expect(dialog.querySelector("form")).toHaveAttribute("aria-busy", "false");
    expect(customCaBundlePath).toBeEnabled();

    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Edit Connection" })).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(editConnection).toHaveFocus());
  });

  it("blocks Escape dismissal while removing, then restores idle dismissal", async () => {
    type RemovalResult = Awaited<ReturnType<BuckyApi["removeConnection"]>>;
    const removal = deferred<RemovalResult>();
    const removeConnection = vi.fn(() => removal.promise);
    await renderWithMockApi({ api: { removeConnection } });
    const user = userEvent.setup();

    await openActiveConnectionEditor(user);
    await user.click(screen.getByRole("button", { name: "Remove connection" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Remove Connection" });
    await user.click(within(dialog).getByRole("button", { name: "Confirm remove connection" }));

    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "Removing connection" })).toBeDisabled(),
    );
    expect(dialog.querySelector("form")).toHaveAttribute("aria-busy", "true");

    await user.keyboard("{Escape}");
    expect(screen.getByRole("alertdialog", { name: "Remove Connection" })).toBeInTheDocument();

    await user.click(dialogOverlay("alert-dialog-overlay"));
    expect(screen.getByRole("alertdialog", { name: "Remove Connection" })).toBeInTheDocument();

    await act(async () => {
      removal.reject(new Error("Removal failed."));
    });
    await waitFor(() =>
      expect(
        within(dialog).getByRole("button", { name: "Confirm remove connection" }),
      ).toBeEnabled(),
    );
    expect(dialog.querySelector("form")).toHaveAttribute("aria-busy", "false");

    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(
        screen.queryByRole("alertdialog", { name: "Remove Connection" }),
      ).not.toBeInTheDocument(),
    );
  });
});

function dialogOverlay(slot: "alert-dialog-overlay" | "dialog-overlay"): HTMLElement {
  const overlay = document.querySelector(`[data-slot="${slot}"]`);
  expect(overlay).toBeInstanceOf(HTMLElement);
  return overlay as HTMLElement;
}
