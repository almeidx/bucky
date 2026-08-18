/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("connection dialog sections flow", () => {
  installAppTestHooks();

  it("renders connection dialogs with grouped sections and scoped actions", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "New connection" }));

    let dialog = await screen.findByRole("dialog", { name: "New Connection" });
    let connectionDialog = within(dialog);
    for (const section of ["Import", "Endpoint", "Credentials", "Security", "Buckets"]) {
      expect(connectionDialog.getByRole("group", { name: section })).toBeInTheDocument();
    }
    expect(connectionDialog.getByRole("button", { name: "Import connections" })).toHaveTextContent(
      "Import connections",
    );
    expect(connectionDialog.getByRole("button", { name: "Save connection" })).toBeInTheDocument();
    expect(
      connectionDialog.queryByRole("button", { name: "Test connection" }),
    ).not.toBeInTheDocument();
    expect(
      connectionDialog.queryByRole("button", { name: "Remove connection" }),
    ).not.toBeInTheDocument();
    await user.type(connectionDialog.getByLabelText("Display name"), "Unsaved draft");
    await user.click(connectionDialog.getByRole("button", { name: "Import connections" }));

    dialog = await screen.findByRole("dialog", { name: "Import Connections" });
    await user.click(within(dialog).getByRole("button", { name: "Back" }));

    dialog = await screen.findByRole("dialog", { name: "New Connection" });
    connectionDialog = within(dialog);
    expect(connectionDialog.getByLabelText("Display name")).toHaveValue("Unsaved draft");
    expect(connectionDialog.getByRole("button", { name: "Import connections" })).toHaveFocus();
    const scrollViewport = dialog.querySelector("[data-slot='scroll-area-viewport']");
    expect(scrollViewport).toBeInstanceOf(HTMLElement);
    expect(scrollViewport).toHaveClass("overscroll-contain", "scroll-fade");
    expect(scrollViewport).toContainElement(connectionDialog.getByLabelText("Provider"));
    expect(scrollViewport).not.toContainElement(
      connectionDialog.getByRole("heading", { name: "New Connection" }),
    );
    expect(scrollViewport).not.toContainElement(
      connectionDialog.getByRole("button", { name: "Save connection" }),
    );

    await user.click(connectionDialog.getByRole("button", { name: "Cancel" }));
    await user.click(await screen.findByRole("button", { name: "Edit active connection" }));

    dialog = await screen.findByRole("dialog", { name: "Edit Connection" });
    connectionDialog = within(dialog);
    expect(connectionDialog.queryByRole("group", { name: "Import" })).not.toBeInTheDocument();
    expect(dialog).toHaveAccessibleDescription("AWS S3");
    expect(dialog.querySelector('[data-slot="dialog-description"]')).toHaveClass("sr-only");
    const idleValidation = connectionDialog.getByRole("note");
    const existingScrollViewport = dialog.querySelector("[data-slot='scroll-area-viewport']");
    expect(idleValidation).toHaveTextContent("Verified");
    expect(existingScrollViewport).not.toContainElement(idleValidation);
    expect(connectionDialog.getByRole("button", { name: "Test connection" })).toHaveTextContent(
      "Test",
    );
    const removeButton = connectionDialog.getByRole("button", { name: "Remove connection" });
    expect(removeButton).toHaveTextContent("Remove");
    expect(connectionDialog.getByRole("button", { name: "Save connection" })).toHaveTextContent(
      "Save",
    );

    await user.click(removeButton);

    dialog = await screen.findByRole("alertdialog", { name: "Remove Connection" });
    const cancelButton = within(dialog).getByRole("button", {
      name: "Cancel remove connection",
    });
    await waitFor(() => expect(cancelButton).toHaveFocus());
    expect(cancelButton).toBeEnabled();
    expect(within(dialog).getByRole("button", { name: "Confirm remove connection" })).toBeEnabled();
  });
});
