/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../../../shared/types.js";
import {
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import {
  fillNewConnectionForm,
  openNewConnectionForm,
  saveNewConnectionForm,
} from "./connectionFormCreateSaveFlowTestHelpers.js";

describe("connection form create snapshot flow", () => {
  installAppTestHooks();

  it("applies new connection snapshots to the sidebar", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await openNewConnectionForm(user);
    expect(await screen.findByRole("heading", { name: "New Connection" })).toBeInTheDocument();
    await fillNewConnectionForm(user, {
      displayName: "Local MinIO",
      endpoint: "https://127.0.0.1:9000",
      region: "us-east-1",
      accessKeyId: "minioadmin",
      secretAccessKey: "minioadmin",
    });

    await saveNewConnectionForm(user);

    await waitFor(() =>
      expect(api.createConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          displayName: "Local MinIO",
          endpoint: "https://127.0.0.1:9000",
          region: "us-east-1",
          secret: {
            accessKeyId: "minioadmin",
            secretAccessKey: "minioadmin",
            sessionToken: undefined,
          },
        }),
      ),
    );
    expect(await screen.findByLabelText("Select connection AWS")).toBeInTheDocument();
    const createdConnection = await screen.findByLabelText("Select connection Local MinIO");
    expect(createdConnection).toBeInTheDocument();
    expect(screen.getByLabelText("Connection count: 2")).toHaveTextContent("2");
    expect(createdConnection).toHaveTextContent("mini...dmin");
    expect(createdConnection).toHaveAccessibleDescription(
      "Custom S3-compatible · us-east-1 · mini...dmin Not tested",
    );
  });

  it("announces first-connection success and moves focus to the stable new-connection action", async () => {
    await renderWithMockApi({
      config: { connections: [] },
      state: { bucket: undefined, connectionId: undefined },
    });
    const user = userEvent.setup();
    const createConnection = await screen.findByRole("button", { name: "Create connection" });
    expect(createConnection).toHaveFocus();

    await user.click(createConnection);
    await fillNewConnectionForm(user, {
      displayName: "First account",
      endpoint: "https://objects.example.test",
      accessKeyId: "FIRST_ACCESS",
      secretAccessKey: "first-secret",
    });
    await saveNewConnectionForm(user);

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "New Connection" })).not.toBeInTheDocument(),
    );
    expect(await screen.findByLabelText("Select connection First account")).toBeInTheDocument();
    const newConnection = screen.getByRole("button", { name: "New connection" });
    await waitFor(() => expect(newConnection).toHaveFocus());
    expect(
      within(screen.getByLabelText("Browser status")).getByText(
        "Connection “First account” saved.",
      ),
    ).toBeInTheDocument();
  });

  it("does not restore stale active tabs after connection save snapshots", async () => {
    const initialState = makeState();
    const staleSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const baseConnection = staleSnapshot.config.connections[0]!;
    staleSnapshot.config.connections = [
      ...staleSnapshot.config.connections,
      {
        ...baseConnection,
        id: "conn_local" as ConnectionId,
        displayName: "Local Lab",
        provider: "minio",
        endpoint: "https://minio.local.test",
        region: "us-east-1",
        addressing: "path",
        maskedAccessKeyId: "MINI...TEST",
        pinnedBuckets: [],
        status: "unverified",
      },
    ];
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        createConnection: vi.fn(async () => staleSnapshot),
      },
    });
    const user = userEvent.setup();

    await openNewConnectionForm(user);
    await fillNewConnectionForm(user, {
      provider: "minio",
      displayName: "Local Lab",
      endpoint: "https://minio.local.test",
      accessKeyId: "MINI_ACCESS",
      secretAccessKey: "mini-secret",
    });
    await saveNewConnectionForm(user);

    await waitFor(() => expect(api.createConnection).toHaveBeenCalledOnce());
    expect(await screen.findByLabelText("Select connection Local Lab")).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
  });
});
