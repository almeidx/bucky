/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { NormalizedError } from "../../../../shared/types.js";
import {
  chooseInspectorAction,
  installAppTestHooks,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";

describe("presign dialog failure flow", () => {
  installAppTestHooks();

  it("surfaces presigned URL generation failures without closing the dialog", async () => {
    const presignError: NormalizedError = {
      category: "session-expired",
      title: "Session expired",
      message: "The session token is expired.",
      hint: "Refresh credentials and try again.",
    };
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    vi.mocked(api.presign).mockRejectedValueOnce(presignError);
    await selectManifest(user);

    await chooseInspectorAction(user, "Create presigned URL");
    await user.clear(screen.getByLabelText("Expiration seconds"));
    await user.type(screen.getByLabelText("Expiration seconds"), "0");
    await user.click(screen.getByLabelText("Generate presigned URL"));

    await waitFor(() =>
      expect(api.presign).toHaveBeenCalledWith(
        expect.objectContaining({
          expiresInSeconds: 1,
        }),
      ),
    );
    expect(await screen.findByText("The session token is expired.")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Presigned GET" })).toBeInTheDocument();
    expect(screen.getByLabelText("Expiration seconds")).toHaveValue(1);
    expect(screen.queryByLabelText("Presigned URL")).not.toBeInTheDocument();
  });

  it("surfaces generic presigned URL generation failures without leaking raw errors", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    vi.mocked(api.presign).mockRejectedValueOnce("signer closed unexpectedly");
    await selectManifest(user);

    await chooseInspectorAction(user, "Create presigned URL");
    await user.click(screen.getByLabelText("Generate presigned URL"));

    expect(await screen.findByText("Presigned URL generation failed.")).toBeInTheDocument();
    expect(screen.queryByText("signer closed unexpectedly")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Presigned GET" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Presigned URL")).not.toBeInTheDocument();
  });

  it("surfaces Error presigned URL generation failures without closing the dialog", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    vi.mocked(api.presign).mockRejectedValueOnce(new Error("Signing key unavailable."));
    await selectManifest(user);

    await chooseInspectorAction(user, "Create presigned URL");
    await user.click(screen.getByLabelText("Generate presigned URL"));

    expect(await screen.findByText("Signing key unavailable.")).toBeInTheDocument();
    expect(screen.queryByText("Presigned URL generation failed.")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Presigned GET" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Presigned URL")).not.toBeInTheDocument();
  });
});
