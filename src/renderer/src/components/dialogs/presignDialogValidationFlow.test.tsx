/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRESIGN_SECONDS,
  MAX_SIGV4_PRESIGN_SECONDS,
} from "../../../../shared/constants.js";
import {
  chooseInspectorAction,
  installAppTestHooks,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";

describe("presign dialog validation flow", () => {
  installAppTestHooks();

  it("bounds presigned URL expiration before submitting to IPC", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await chooseInspectorAction(user, "Create presigned URL");
    const expirationInput = await screen.findByLabelText("Expiration seconds");
    expect(expirationInput).toHaveAttribute("min", "1");
    expect(expirationInput).toHaveAttribute("max", String(MAX_SIGV4_PRESIGN_SECONDS));
    await user.clear(expirationInput);
    await user.type(expirationInput, String(MAX_SIGV4_PRESIGN_SECONDS + 120));
    await user.click(screen.getByLabelText("Generate presigned URL"));

    await waitFor(() =>
      expect(api.presign).toHaveBeenCalledWith(
        expect.objectContaining({
          expiresInSeconds: MAX_SIGV4_PRESIGN_SECONDS,
        }),
      ),
    );
  });

  it("defaults empty presigned URL expiration before submitting to IPC", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await chooseInspectorAction(user, "Create presigned URL");
    const expirationInput = await screen.findByLabelText("Expiration seconds");
    await user.clear(expirationInput);
    await user.click(screen.getByLabelText("Generate presigned URL"));

    await waitFor(() =>
      expect(api.presign).toHaveBeenCalledWith(
        expect.objectContaining({
          expiresInSeconds: DEFAULT_PRESIGN_SECONDS,
        }),
      ),
    );
    expect(expirationInput).toHaveValue(DEFAULT_PRESIGN_SECONDS);
  });
});
