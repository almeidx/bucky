/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("connection import HTTP warning flow", () => {
  installAppTestHooks();

  it("requires explicit acceptance before importing HTTP connections with secrets", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    vi.mocked(api.importCandidates).mockResolvedValueOnce([
      {
        id: "rclone:local",
        source: "rclone",
        profileName: "local",
        displayName: "Local object store",
        endpoint:
          "HTTP://AKIA_IMPORT:RAW_IMPORT_SECRET@127.0.0.1:9000/private?X-Amz-Signature=RAW_IMPORT_SIGNATURE&safe=1",
        hasSecret: true,
      },
    ]);

    await user.click(await screen.findByLabelText("New connection"));
    await user.click(await screen.findByLabelText("Import connections"));
    await user.click(await screen.findByLabelText("Import Local object store"));

    expect(
      await screen.findByText(/Local object store uses an unencrypted HTTP endpoint/u),
    ).toBeInTheDocument();
    expect(screen.getByText(/X-Amz-Signature=\[REDACTED\]/u)).toBeInTheDocument();
    expect(screen.getByText(/safe=1/u)).toBeInTheDocument();
    expect(screen.queryByText(/AKIA_IMPORT/u)).not.toBeInTheDocument();
    expect(screen.queryByText(/RAW_IMPORT_SECRET/u)).not.toBeInTheDocument();
    expect(screen.queryByText(/RAW_IMPORT_SIGNATURE/u)).not.toBeInTheDocument();
    expect(api.importConnection).not.toHaveBeenCalled();

    await user.click(screen.getByLabelText("Accept HTTP import warning"));

    await waitFor(() => expect(api.importConnection).toHaveBeenCalledWith("rclone:local", true));
  });

  it("keeps HTTP import warning endpoints blank when import metadata omits them", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    vi.mocked(api.importCandidates).mockResolvedValueOnce([
      {
        id: "aws:blank",
        source: "aws",
        profileName: "blank",
        displayName: "Blank endpoint import",
        endpoint: "   ",
        hasSecret: true,
        requiresHttpWarning: true,
      },
    ]);

    await user.click(await screen.findByLabelText("New connection"));
    await user.click(await screen.findByLabelText("Import connections"));
    await user.click(await screen.findByLabelText("Import Blank endpoint import"));

    expect(
      await screen.findByText(/Blank endpoint import uses an unencrypted HTTP endpoint/u),
    ).toBeInTheDocument();
    const summary = document.querySelector(".result-summary");
    expect(summary).toBeInstanceOf(HTMLElement);
    expect(
      within(summary as HTMLElement).getByText("Endpoint").nextElementSibling,
    ).toHaveTextContent("");
    expect(screen.queryByText("undefined")).not.toBeInTheDocument();
    expect(api.importConnection).not.toHaveBeenCalled();
  });
});
