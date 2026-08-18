/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ConnectionId, RendererSnapshot } from "../../../../shared/types.js";
import {
  connectionId,
  deferred,
  installAppTestHooks,
  makeSnapshot,
  makeState,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("connection removal flow", () => {
  installAppTestHooks();

  it("removes the active connection from the editor and switches to the remaining connection", async () => {
    const backupConnectionId = "conn_archive" as ConnectionId;
    const baseConnection = makeSnapshot(makeState()).config.connections[0]!;
    const connections: RendererSnapshot["config"]["connections"] = [
      baseConnection,
      {
        ...baseConnection,
        id: backupConnectionId,
        displayName: "Archive Account",
        provider: "backblaze-b2",
        endpoint: "https://s3.us-west-004.backblazeb2.com",
        region: "us-west-004",
        maskedAccessKeyId: "B2...TEST",
      },
    ];
    const listBuckets = vi.fn(async (id: ConnectionId) =>
      id === backupConnectionId
        ? [{ name: "archive", status: "verified" as const, manuallyPinned: false }]
        : [{ name: "example-backups", status: "verified" as const, manuallyPinned: false }],
    );
    const { api } = await renderWithMockApi({
      config: { connections },
      api: { listBuckets },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    listBuckets.mockClear();

    await user.click(screen.getByRole("button", { name: "Edit active connection" }));
    await user.click(screen.getByRole("button", { name: "Remove connection" }));

    const dialog = await screen.findByRole("alertdialog", { name: "Remove “AWS”?" });
    expect(dialog).toHaveAccessibleDescription(
      "AWS S3 · https://s3.amazonaws.com/ · us-east-1 · AKIA...TEST. Bucky will delete this saved connection and its stored secret; buckets and objects are unchanged.",
    );
    await user.click(within(dialog).getByRole("button", { name: "Confirm remove connection" }));

    await waitFor(() => expect(api.removeConnection).toHaveBeenCalledWith(connectionId));
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId: backupConnectionId,
          bucket: undefined,
          prefix: "",
          filterText: "",
          selectedKeys: [],
          selectedRowIds: [],
        }),
      ),
    );
    expect(screen.queryByLabelText("Select connection AWS")).not.toBeInTheDocument();
    const fallbackConnection = screen.getByLabelText("Select connection Archive Account");
    expect(fallbackConnection).toHaveAttribute("aria-current", "page");
    await waitFor(() => expect(fallbackConnection).toHaveFocus());
    expect(await screen.findByLabelText("Open bucket archive")).toBeInTheDocument();
    expect(listBuckets).toHaveBeenCalledWith(backupConnectionId);
  });

  it("cancels connection removal from the confirmation dialog", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "Edit active connection" }));
    const editor = screen.getByRole("dialog", { name: "Edit Connection" });
    const displayName = within(editor).getByLabelText("Display name");
    await user.clear(displayName);
    await user.type(displayName, "Unsaved AWS label");
    await user.click(screen.getByRole("button", { name: "Remove connection" }));

    const dialog = await screen.findByRole("alertdialog", { name: "Remove “AWS”?" });
    await user.click(within(dialog).getByRole("button", { name: "Cancel remove connection" }));

    await waitFor(() =>
      expect(screen.queryByRole("alertdialog", { name: "Remove “AWS”?" })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("dialog", { name: "Edit Connection" })).toBeInTheDocument();
    expect(screen.getByLabelText("Display name")).toHaveValue("Unsaved AWS label");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Remove connection" })).toHaveFocus(),
    );
    expect(api.removeConnection).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Select connection AWS")).toBeInTheDocument();
  });

  it("surfaces connection removal failures without closing the confirmation", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const retry = deferred<RendererSnapshot>();
    let attempts = 0;
    const removedSnapshot = makeSnapshot(makeState());
    removedSnapshot.config.connections = [];
    const { api } = await renderWithMockApi({
      api: {
        removeConnection: vi.fn(() => {
          attempts += 1;
          return attempts === 1
            ? Promise.reject(new Error("Secret deletion failed."))
            : retry.promise;
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(await screen.findByRole("button", { name: "Edit active connection" }));
      await user.click(screen.getByRole("button", { name: "Remove connection" }));
      await user.click(
        screen.getByRole("button", {
          name: "Confirm remove connection",
        }),
      );

      await waitFor(() => expect(api.removeConnection).toHaveBeenCalledWith(connectionId));
      const dialog = screen.getByRole("alertdialog", { name: "Remove “AWS”?" });
      const alert = await within(dialog).findByRole("alert", { name: "Connection not removed" });
      expect(alert).toHaveTextContent("Secret deletion failed.");
      expect(screen.getByLabelText("Select connection AWS")).toBeInTheDocument();
      await user.click(within(dialog).getByRole("button", { name: "Retry remove connection" }));
      await waitFor(() =>
        expect(within(dialog).queryByRole("alert", { name: "Connection not removed" })).toBeNull(),
      );
      expect(
        within(dialog).getByRole("button", { name: "Removing AWS connection" }),
      ).toBeDisabled();
      expect(api.removeConnection).toHaveBeenCalledTimes(2);
      await act(async () => retry.resolve(removedSnapshot));
      await waitFor(() =>
        expect(screen.queryByRole("alertdialog", { name: "Remove “AWS”?" })).toBeNull(),
      );
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
