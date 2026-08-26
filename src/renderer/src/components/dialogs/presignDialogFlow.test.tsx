/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MAX_SIGV4_PRESIGN_SECONDS } from "../../../../shared/constants.js";
import type { NormalizedError, PresignResult } from "../../../../shared/types.js";
import {
  chooseInspectorAction,
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";

const presignError: NormalizedError = {
  category: "session-expired",
  title: "Session expired",
  message: "The session token is expired.",
  hint: "Refresh credentials and try again.",
};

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
    const dialog = screen.getByRole("dialog", { name: "Presigned GET" });
    expect(within(dialog).getByText("example-backups", { exact: true })).toBeInTheDocument();
    expect(within(dialog).getByText("manifest.json", { exact: true })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel" })).not.toHaveFocus();
    expect(screen.getByLabelText("Expiration seconds")).toHaveAttribute("min", "1");
    expect(screen.getByLabelText("Expiration seconds")).toHaveAttribute(
      "max",
      String(MAX_SIGV4_PRESIGN_SECONDS),
    );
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
    expect(screen.getByText("2 minutes (120 seconds)")).toBeInTheDocument();
    expect(screen.getByLabelText("Regenerate presigned URL")).toHaveFocus();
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

    await user.type(screen.getByLabelText("Download filename"), ".download");
    expect(screen.queryByLabelText("Presigned URL")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Generate presigned URL")).toBeEnabled();
  });

  it.each([
    { case: "blank", value: "", message: "Enter an expiration in whole seconds." },
    {
      case: "zero",
      value: "0",
      message: "Enter a value from 1 to 604,800 seconds.",
    },
    { case: "decimal", value: "1.5", message: "Enter a whole number of seconds." },
    {
      case: "oversized",
      value: "604801",
      message: "Enter a value from 1 to 604,800 seconds.",
    },
  ])("blocks $case expiry input without coercing it", async ({ value, message }) => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);
    await chooseInspectorAction(user, "Create presigned URL");

    const expires = screen.getByLabelText("Expiration seconds");
    await user.clear(expires);
    if (value) {
      await user.type(expires, value);
    }

    expect(expires).toHaveAttribute("aria-invalid", "true");
    expect(expires).toHaveAttribute(
      "aria-describedby",
      "presign-expiration-seconds-description presign-expiration-seconds-error",
    );
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.getByLabelText("Generate presigned URL")).toBeDisabled();
    await user.keyboard("{Enter}");
    expect(api.presign).not.toHaveBeenCalled();
  });

  it("clears the prior URL during regeneration and leaves none after failure", async () => {
    const pending = Promise.withResolvers<PresignResult>();
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    vi.mocked(api.presign)
      .mockResolvedValueOnce({
        url: "https://signed.example.test/first",
        expiresInSeconds: 900,
        warnings: [],
      })
      .mockImplementationOnce(() => pending.promise);
    await selectManifest(user);
    await chooseInspectorAction(user, "Create presigned URL");
    await user.click(screen.getByLabelText("Generate presigned URL"));
    await screen.findByLabelText("Presigned URL");

    await user.click(screen.getByLabelText("Regenerate presigned URL"));
    expect(screen.queryByLabelText("Presigned URL")).not.toBeInTheDocument();
    for (const label of ["Expiration seconds", "Download filename"]) {
      const control = screen.getByLabelText(label);
      expect(control).toBeDisabled();
      expect(control.closest('[data-slot="field"]')).toHaveAttribute("data-disabled", "true");
    }

    pending.reject(new Error("Signer unavailable."));
    expect(await screen.findByRole("alert", { name: "Action failed" })).toHaveTextContent(
      "Signer unavailable.",
    );
    expect(screen.queryByLabelText("Presigned URL")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Generate presigned URL")).toBeEnabled();
  });

  it.each([
    {
      case: "normalized errors",
      rejection: presignError,
      message: "The session token is expired.",
      hiddenText: "Presigned URL generation failed.",
    },
    {
      case: "raw string rejections",
      rejection: "signer closed unexpectedly",
      message: "Presigned URL generation failed.",
      hiddenText: "signer closed unexpectedly",
    },
    {
      case: "Error rejections",
      rejection: new Error("Signing key unavailable."),
      message: "Signing key unavailable.",
      hiddenText: "Presigned URL generation failed.",
    },
  ])(
    "surfaces $case from presigned URL generation without closing the dialog",
    async ({ rejection, message, hiddenText }) => {
      const { api } = await renderWithMockApi();
      const user = userEvent.setup();
      vi.mocked(api.presign).mockRejectedValueOnce(rejection);
      await selectManifest(user);

      await chooseInspectorAction(user, "Create presigned URL");
      await user.click(screen.getByLabelText("Generate presigned URL"));

      await waitFor(() =>
        expect(api.presign).toHaveBeenCalledWith(
          expect.objectContaining({
            expiresInSeconds: 3600,
          }),
        ),
      );
      const dialog = screen.getByRole("dialog", { name: "Presigned GET" });
      const alert = await within(dialog).findByRole("alert", { name: "Action failed" });
      expect(alert).toHaveTextContent(message);
      expect(screen.queryByText(hiddenText)).not.toBeInTheDocument();
      expect(screen.getByLabelText("Expiration seconds")).toHaveValue(3600);
      expect(screen.queryByLabelText("Presigned URL")).not.toBeInTheDocument();
    },
  );
});
