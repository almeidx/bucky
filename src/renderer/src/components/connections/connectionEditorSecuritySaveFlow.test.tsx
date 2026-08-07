/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { connectionId, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import {
  baseConnection,
  openActiveConnectionEditor,
  saveConnection,
} from "./connectionEditorFlowTestHelpers.js";

describe("connection editor security save flow", () => {
  installAppTestHooks();

  it("requires HTTP warning acceptance when editing a stored-credential connection to HTTP", async () => {
    const base = baseConnection();
    const { api } = await renderWithMockApi({
      config: {
        connections: [
          {
            ...base,
            endpoint: "https://objects.example.test",
            acceptedHttpWarning: false,
            secretStorage: "keyring",
          },
        ],
      },
    });
    const user = userEvent.setup();

    await openActiveConnectionEditor(user);
    await user.clear(await screen.findByLabelText("Endpoint URL"));
    await user.type(screen.getByLabelText("Endpoint URL"), "http://127.0.0.1:9000");

    expect(
      await screen.findByText("Credentials will be sent over unencrypted HTTP."),
    ).toBeInTheDocument();

    await saveConnection(user);
    expect(api.updateConnection).not.toHaveBeenCalled();

    await user.click(screen.getByRole("checkbox", { name: "Accept HTTP credential warning" }));
    await saveConnection(user);

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          id: connectionId,
          endpoint: "http://127.0.0.1:9000",
          acceptedHttpWarning: true,
        }),
      ),
    );
  });

  it("does not warn for HTTP metadata-only connections without stored credential material", async () => {
    const base = baseConnection();
    const { api } = await renderWithMockApi({
      config: {
        connections: [
          {
            ...base,
            endpoint: "http://127.0.0.1:9000",
            acceptedHttpWarning: false,
            maskedAccessKeyId: "",
            secretStorage: "keyring",
          },
        ],
      },
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    expect(
      screen.queryByText("This endpoint sends credentials over unencrypted HTTP."),
    ).not.toBeInTheDocument();

    await openActiveConnectionEditor(user);

    expect(
      screen.queryByText("Credentials will be sent over unencrypted HTTP."),
    ).not.toBeInTheDocument();

    await saveConnection(user);

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          id: connectionId,
          endpoint: "http://127.0.0.1:9000",
          acceptedHttpWarning: false,
        }),
      ),
    );
  });

  it("allows existing connections to disable skip TLS verification", async () => {
    const base = baseConnection();
    const { api } = await renderWithMockApi({
      config: {
        connections: [
          {
            ...base,
            skipTlsVerify: true,
          },
        ],
      },
    });
    const user = userEvent.setup();

    expect(
      await screen.findByText("TLS verification is disabled for this connection."),
    ).toBeInTheDocument();

    await openActiveConnectionEditor(user);
    expect(screen.getByRole("checkbox", { name: "Skip TLS verification" })).toBeChecked();
    expect(
      await screen.findByText(
        "TLS certificate verification is disabled. Prefer a custom CA bundle whenever possible.",
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("checkbox", { name: "Skip TLS verification" }));
    await saveConnection(user);

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          id: connectionId,
          skipTlsVerify: false,
        }),
      ),
    );
    await waitFor(() =>
      expect(screen.queryByText("TLS verification is disabled for this connection.")).toBeNull(),
    );
  });
});
