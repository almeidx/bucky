/* @vitest-environment jsdom */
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

    let dialog = await screen.findByRole("dialog", { name: "New Connection dialog" });
    let connectionDialog = within(dialog);
    for (const heading of ["Import", "Endpoint", "Credentials", "Security", "Buckets"]) {
      expect(connectionDialog.getByRole("heading", { name: heading })).toBeInTheDocument();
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

    await user.click(connectionDialog.getByLabelText("Close dialog"));
    await user.click(await screen.findByRole("button", { name: "Edit active connection" }));

    dialog = await screen.findByRole("dialog", { name: "Connection dialog" });
    connectionDialog = within(dialog);
    expect(connectionDialog.queryByRole("heading", { name: "Import" })).not.toBeInTheDocument();
    expect(connectionDialog.getByText("verified")).toBeInTheDocument();
    expect(connectionDialog.getByRole("button", { name: "Test connection" })).toHaveTextContent(
      "Test",
    );
    const removeButton = connectionDialog.getByRole("button", { name: "Remove connection" });
    expect(removeButton).toHaveTextContent("Remove");
    expect(connectionDialog.getByRole("button", { name: "Save connection" })).toHaveTextContent(
      "Save",
    );

    await user.click(removeButton);

    dialog = await screen.findByRole("dialog", { name: "Remove Connection dialog" });
    await waitFor(() => expect(within(dialog).getByLabelText("Close dialog")).toHaveFocus());
    expect(within(dialog).getByRole("button", { name: "Cancel remove connection" })).toBeEnabled();
    expect(within(dialog).getByRole("button", { name: "Confirm remove connection" })).toBeEnabled();
  });
});
