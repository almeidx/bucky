/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("command palette connection open flow", () => {
  installAppTestHooks();

  it("opens the active connection editor from the command palette", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await user.keyboard("{Control>}k{/Control}");
    await user.click(screen.getByRole("option", { name: "Edit Active Connection" }));

    const dialog = await screen.findByRole("dialog", { name: "Edit Connection" });
    const connectionDialog = within(dialog);
    expect(connectionDialog.getByRole("heading", { name: "Edit Connection" })).toBeInTheDocument();
    expect(connectionDialog.getByLabelText("Display name")).toHaveValue("AWS");
    expect(connectionDialog.getByLabelText("Provider")).toHaveValue("aws-s3");
    expect(connectionDialog.getByLabelText("Endpoint URL")).toHaveValue("https://s3.amazonaws.com");
    expect(connectionDialog.getByLabelText("Region")).toHaveValue("us-east-1");
    expect(api.testConnection).not.toHaveBeenCalled();
  });

  it("opens the new connection form from the command palette", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    const opener = await screen.findByRole("textbox", { name: "Path or S3 URI" });
    opener.focus();

    await user.keyboard("{Control>}k{/Control}");
    await user.click(screen.getByRole("option", { name: "New Connection" }));

    const dialog = await screen.findByRole("dialog", { name: "New Connection" });
    const connectionDialog = within(dialog);
    expect(connectionDialog.getByRole("heading", { name: "New Connection" })).toBeInTheDocument();
    const displayName = connectionDialog.getByLabelText("Display name");
    expect(displayName).toHaveValue("");
    await waitFor(() => expect(displayName).toHaveFocus());
    expect(connectionDialog.getByLabelText("Provider")).toHaveValue("custom");
    expect(connectionDialog.getByLabelText("Endpoint URL")).toHaveValue("");
    expect(connectionDialog.getByLabelText("Region")).toHaveValue("us-east-1");

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "New Connection" })).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(opener).toHaveFocus());
  });
});
