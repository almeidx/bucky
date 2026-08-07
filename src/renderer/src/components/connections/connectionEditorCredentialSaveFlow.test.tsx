/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { connectionId, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import { openActiveConnectionEditor, saveConnection } from "./connectionEditorFlowTestHelpers.js";

describe("connection editor credential save flow", () => {
  installAppTestHooks();

  it("blocks partial replacement credentials in the connection editor", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await openActiveConnectionEditor(user);
    await user.type(screen.getByLabelText("Access key ID"), "AKIA_PARTIAL");

    expect(
      await screen.findByText(
        "Enter both access key ID and secret access key to replace stored credentials.",
      ),
    ).toBeInTheDocument();

    await saveConnection(user);

    expect(api.updateConnection).not.toHaveBeenCalled();
  });

  it("sends replacement credentials when credential fields are filled in the editor", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await openActiveConnectionEditor(user);
    await user.type(screen.getByLabelText("Access key ID"), "AKIA_REPLACED");
    await user.type(screen.getByLabelText("Secret access key"), "replacement-secret");
    await saveConnection(user);

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          id: connectionId,
          secret: {
            accessKeyId: "AKIA_REPLACED",
            secretAccessKey: "replacement-secret",
            sessionToken: undefined,
            sessionExpiresAt: undefined,
          },
        }),
      ),
    );
  });
});
