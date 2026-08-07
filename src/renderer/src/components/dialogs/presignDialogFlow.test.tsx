/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  chooseInspectorAction,
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";

describe("presign dialog flow", () => {
  installAppTestHooks();

  it("generates presigned URLs from the inspector", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    vi.mocked(api.presign).mockResolvedValueOnce({
      url: "https://signed.example.test",
      expiresInSeconds: 120,
      warnings: [
        "This connection uses temporary credentials; the URL expires when the session token expires.",
      ],
    });
    await selectManifest(user);

    await chooseInspectorAction(user, "Create presigned URL");
    await waitFor(() => expect(screen.getByLabelText("Expiration seconds")).toHaveFocus());
    expect(screen.getByRole("button", { name: "Cancel" })).not.toHaveFocus();
    await user.clear(screen.getByLabelText("Expiration seconds"));
    await user.type(screen.getByLabelText("Expiration seconds"), "900");
    await user.type(screen.getByLabelText("Download filename"), "manifest.json");
    await user.click(screen.getByLabelText("Generate presigned URL"));

    await waitFor(() =>
      expect(api.presign).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        key: "manifest.json",
        expiresInSeconds: 900,
        filename: "manifest.json",
      }),
    );
    expect(await screen.findByLabelText("Presigned URL")).toHaveValue(
      "https://signed.example.test",
    );
    expect(await screen.findByText("Effective expiry")).toBeInTheDocument();
    expect(screen.getByText("120 seconds")).toBeInTheDocument();
    expect(
      screen.getByText(
        "This connection uses temporary credentials; the URL expires when the session token expires.",
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByLabelText("Copy presigned URL"));

    expect(writeText).toHaveBeenCalledWith("https://signed.example.test");

    writeText.mockRejectedValueOnce(new Error("Clipboard locked."));
    await user.click(screen.getByLabelText("Copy presigned URL"));
    expect(
      await screen.findAllByText("Copy presigned URL failed: Clipboard locked."),
    ).not.toHaveLength(0);
  });
});
