/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("connection import availability flow", () => {
  installAppTestHooks();

  it("disables connection import when host config sources are unavailable", async () => {
    const { api } = await renderWithMockApi({
      capabilities: {
        importAwsReadable: false,
        importRcloneReadable: false,
      },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByLabelText("New connection"));
    const importButton = await screen.findByLabelText("Import connections");

    expect(importButton).toBeDisabled();
    expect(importButton).toHaveTextContent("Import unavailable");
    expect(
      screen.getByText("AWS CLI and rclone import files are unreadable or absent in this runtime."),
    ).toBeInTheDocument();

    await user.click(importButton);

    expect(api.importCandidates).not.toHaveBeenCalled();
  });

  it("keeps unavailable import guidance scoped to the new connection dialog", async () => {
    const { api } = await renderWithMockApi({
      capabilities: {
        importAwsReadable: false,
        importRcloneReadable: false,
        warnings: [
          "AWS CLI import files are unreadable or absent.",
          "rclone import file is unreadable or absent.",
        ],
      },
    });
    const user = userEvent.setup();
    const importUnavailable =
      "AWS CLI and rclone import files are unreadable or absent in this runtime.";

    expect(screen.queryByText(importUnavailable)).not.toBeInTheDocument();
    expect(document.querySelector(".warning-stack")).toBeNull();

    await user.click(await screen.findByLabelText("New connection"));

    const dialog = await screen.findByRole("dialog", { name: "New Connection dialog" });
    expect(within(dialog).getByText(importUnavailable)).toBeInTheDocument();
    expect(document.querySelector(".warning-stack")).toBeNull();

    await user.click(within(dialog).getByLabelText("Close dialog"));

    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "New Connection dialog" }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.queryByText(importUnavailable)).not.toBeInTheDocument();
    expect(api.importCandidates).not.toHaveBeenCalled();
  });
});
