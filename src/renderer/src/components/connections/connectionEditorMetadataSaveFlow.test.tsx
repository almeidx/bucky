/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { connectionId, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import {
  baseConnection,
  lastUpdateConnectionInput,
  openActiveConnectionEditor,
  saveConnection,
} from "./connectionEditorFlowTestHelpers.js";

describe("connection editor metadata save flow", () => {
  installAppTestHooks();

  it("preserves existing credentials when saving connection edits with blank credential fields", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const editConnection = await screen.findByRole("button", {
      name: "Edit active connection",
    });

    await openActiveConnectionEditor(user);
    await user.clear(await screen.findByLabelText("Display name"));
    await user.type(screen.getByLabelText("Display name"), "AWS Work");
    await user.clear(screen.getByLabelText("Endpoint URL"));
    await user.type(screen.getByLabelText("Endpoint URL"), "https://s3.us-east-1.amazonaws.com");
    await saveConnection(user);

    await waitFor(() => expect(api.updateConnection).toHaveBeenCalled());
    const update = lastUpdateConnectionInput(api);
    expect(update).toEqual(
      expect.objectContaining({
        id: connectionId,
        displayName: "AWS Work",
        endpoint: "https://s3.us-east-1.amazonaws.com",
      }),
    );
    expect(update).not.toHaveProperty("secret");
    expect(await screen.findByText("Connection saved.")).toBeInTheDocument();
    await waitFor(() => expect(editConnection).toHaveFocus());
  });

  it("clears custom CA and updates pinned buckets when editing a connection", async () => {
    const base = baseConnection();
    const { api } = await renderWithMockApi({
      config: {
        connections: [
          {
            ...base,
            customCaBundlePath: "/etc/ssl/minio-ca.pem",
            pinnedBuckets: ["example-backups", "media"],
          },
        ],
      },
    });
    const user = userEvent.setup();

    await openActiveConnectionEditor(user);
    await user.clear(await screen.findByLabelText("Custom CA bundle path"));
    await user.clear(screen.getByLabelText("Pinned buckets"));
    await user.type(screen.getByLabelText("Pinned buckets"), "logs\nreports");
    await saveConnection(user);

    await waitFor(() => expect(api.updateConnection).toHaveBeenCalled());
    const update = lastUpdateConnectionInput(api);
    expect(update).toEqual(
      expect.objectContaining({
        id: connectionId,
        customCaBundlePath: undefined,
        pinnedBuckets: ["logs", "reports"],
      }),
    );
    expect(update).not.toHaveProperty("secret");
  });
});
