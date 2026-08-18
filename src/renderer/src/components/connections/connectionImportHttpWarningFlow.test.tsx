/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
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
    await user.click(
      await screen.findByRole("button", {
        name: "Import selected: Local object store from rclone",
      }),
    );

    expect(
      await screen.findByText(/Local object store uses an unencrypted HTTP endpoint/u),
    ).toBeInTheDocument();
    expect(screen.getByText("http://127.0.0.1:9000")).toBeInTheDocument();
    expect(screen.queryByText(/AKIA_IMPORT/u)).not.toBeInTheDocument();
    expect(screen.queryByText(/RAW_IMPORT_SECRET/u)).not.toBeInTheDocument();
    expect(screen.queryByText(/RAW_IMPORT_SIGNATURE/u)).not.toBeInTheDocument();
    expect(api.importConnection).not.toHaveBeenCalled();

    const acceptButton = screen.getByRole("button", {
      name: "Accept HTTP risk and import: Local object store from rclone",
    });
    expect(acceptButton).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Review profiles" }));
    expect(
      screen.getByRole("button", {
        name: "Select Local object store from rclone, Custom S3-compatible",
      }),
    ).toHaveFocus();

    await user.click(
      screen.getByRole("button", {
        name: "Import selected: Local object store from rclone",
      }),
    );
    await user.click(
      screen.getByRole("button", {
        name: "Accept HTTP risk and import: Local object store from rclone",
      }),
    );

    await waitFor(() =>
      expect(api.importConnection).toHaveBeenCalledWith("rclone:local", true, false),
    );
  });

  it("preflights plaintext storage and focuses its candidate-specific gate", async () => {
    const { api } = await renderWithMockApi({
      capabilities: { keyringAvailable: false },
    });
    const user = userEvent.setup();
    vi.mocked(api.importCandidates).mockResolvedValueOnce([
      {
        id: "aws:plaintext",
        source: "aws",
        profileName: "plaintext",
        displayName: "Plaintext import",
        hasSecret: true,
      },
    ]);

    await user.click(await screen.findByLabelText("New connection"));
    await user.click(await screen.findByLabelText("Import connections"));
    await user.click(
      await screen.findByRole("button", {
        name: "Import selected: Plaintext import from AWS CLI",
      }),
    );

    expect(api.importConnection).not.toHaveBeenCalled();
    expect(screen.getByText("Plaintext credential storage")).toBeInTheDocument();
    expect(screen.getByText(/plaintext config file/u)).toBeInTheDocument();
    const acceptButton = screen.getByRole("button", {
      name: "Allow plaintext and import: Plaintext import from AWS CLI",
    });
    expect(acceptButton).toHaveFocus();

    await user.click(acceptButton);

    await waitFor(() =>
      expect(api.importConnection).toHaveBeenCalledWith("aws:plaintext", false, true),
    );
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
    await user.click(
      await screen.findByRole("button", {
        name: "Import selected: Blank endpoint import from AWS CLI",
      }),
    );

    expect(
      await screen.findByText(/Blank endpoint import uses an unencrypted HTTP endpoint/u),
    ).toBeInTheDocument();
    expect(
      screen
        .getByText("Endpoint", { exact: true, selector: '[data-slot="item-title"]' })
        .closest('[data-slot="item"]'),
    ).toHaveTextContent("Endpoint unavailable");
    expect(screen.queryByText("undefined")).not.toBeInTheDocument();
    expect(api.importConnection).not.toHaveBeenCalled();
  });
});
