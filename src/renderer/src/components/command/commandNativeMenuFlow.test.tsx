/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../shared/types.js";
import {
  connectionId,
  emitNativeMenuCommand,
  installAppTestHooks,
  makeSnapshot,
  makeState,
  nextTick,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";

function makeSingleItemListPrefix() {
  return vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
    bucket: request.bucket,
    prefix: request.prefix,
    rows: [
      {
        id: `object:${request.prefix}item.txt`,
        type: "object" as const,
        key: `${request.prefix}item.txt`,
        displayName: "item.txt",
        size: 64,
      },
    ],
    isTruncated: false,
    loadedCount: 1,
    statusMessage: `Loaded ${request.prefix || "root"}.`,
  }));
}

describe("command native menu flow", () => {
  installAppTestHooks();

  it("opens the command palette from the native menu with a fresh query", async () => {
    const { api } = await renderWithMockApi({
      state: {
        bucket: undefined,
        loaded: false,
      },
    });
    const user = userEvent.setup();

    await emitNativeMenuCommand(api, "command-palette");
    const firstInput = await screen.findByRole("combobox", { name: "Command palette" });
    await user.type(firstInput, "zzzzzz");
    const firstResults = screen.getByRole("listbox", { name: "Command results" });
    const emptyState = within(firstResults)
      .getByText("No commands match “zzzzzz”.")
      .closest('[data-slot="command-empty"]');
    expect(emptyState).toHaveAttribute("aria-live", "polite");
    expect(emptyState).toHaveTextContent("No commands match “zzzzzz”.");

    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("combobox", { name: "Command palette" })).not.toBeInTheDocument(),
    );

    await emitNativeMenuCommand(api, "command-palette");
    const reopenedInput = await screen.findByRole("combobox", { name: "Command palette" });
    const results = screen.getByRole("listbox", { name: "Command results" });
    const paletteResults = within(results);

    expect(reopenedInput).toHaveValue("");
    expect(paletteResults.getByRole("option", { name: "Refresh" })).toBeInTheDocument();
    expect(paletteResults.queryByRole("status")).not.toBeInTheDocument();
  });

  it("uses native menu commands without rendering a duplicate app menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    expect(screen.queryByRole("button", { name: "Providers menu" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "File menu" })).not.toBeInTheDocument();
    const opener = await screen.findByRole("textbox", { name: "Path or S3 URI" });
    opener.focus();

    await emitNativeMenuCommand(api, "new-connection");

    const dialog = await screen.findByRole("dialog", { name: "New Connection" });
    await waitFor(() => expect(within(dialog).getByLabelText("Display name")).toHaveFocus());

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "New Connection" })).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it("ignores native layout commands before the startup snapshot loads", async () => {
    const snapshotLoad = Promise.withResolvers<RendererSnapshot>();
    const { api } = await renderWithMockApi({
      api: {
        snapshot: vi.fn(() => snapshotLoad.promise),
      },
    });

    await emitNativeMenuCommand(api, "toggle-inspector");
    await emitNativeMenuCommand(api, "toggle-transfers");
    await emitNativeMenuCommand(api, "toggle-diagnostics");

    await nextTick();
    expect(api.setLayout).not.toHaveBeenCalled();
    expect(screen.queryByText("Diagnostics")).not.toBeInTheDocument();

    await act(async () => {
      snapshotLoad.resolve(makeSnapshot(makeState()));
      await snapshotLoad.promise;
    });
    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
  });

  it("runs tab, path, and diagnostics commands from the native menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await emitNativeMenuCommand(api, "focus-path");
    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: "Path or S3 URI" })).toHaveFocus(),
    );

    await emitNativeMenuCommand(api, "toggle-diagnostics");

    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ diagnosticsOpen: true }),
      ),
    );
    const openedDiagnostics = await screen.findByLabelText("Diagnostics");
    expect(
      within(openedDiagnostics).getByRole("switch", { name: "Verbose logging" }),
    ).toHaveFocus();

    const layoutCallCount = vi.mocked(api.setLayout).mock.calls.length;
    await emitNativeMenuCommand(api, "toggle-diagnostics");
    await nextTick();

    expect(api.setLayout).toHaveBeenCalledTimes(layoutCallCount);
    const diagnostics = screen.getByRole("dialog", { name: "Diagnostics" });
    expect(diagnostics).toBeInTheDocument();

    await user.click(within(diagnostics).getByRole("button", { name: "Close" }));

    await waitFor(() => {
      const closedDiagnostics = screen.queryByLabelText("Diagnostics");
      expect(closedDiagnostics?.hasAttribute("data-closed") ?? true).toBe(true);
    });
    expect(screen.getByRole("textbox", { name: "Path or S3 URI" })).toHaveFocus();

    await emitNativeMenuCommand(api, "toggle-inspector");

    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ inspectorOpen: false }),
      ),
    );

    await emitNativeMenuCommand(api, "new-tab");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          historyBack: [],
          historyForward: [],
          loaded: false,
          prefix: "",
          selectedKeys: [],
          selectedRowIds: [],
        }),
      ),
    );
    const newTab = vi.mocked(api.updateTab).mock.calls.at(-1)?.[0];
    expect(newTab).toBeDefined();

    await emitNativeMenuCommand(api, "close-tab");

    await waitFor(() => expect(api.closeTab).toHaveBeenLastCalledWith(newTab!.id));
  });

  it("ignores native refresh commands while a connection shell has no bucket", async () => {
    const { api } = await renderWithMockApi({
      state: {
        bucket: undefined,
        loaded: false,
      },
    });

    await screen.findByLabelText("Open bucket example-backups");
    vi.mocked(api.listPrefix).mockClear();

    await emitNativeMenuCommand(api, "refresh");

    await nextTick();
    expect(api.listPrefix).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
  });

  it.each([
    {
      capabilities: { importAwsReadable: false, importRcloneReadable: false },
      expectedCandidateCalls: 0,
      expectedDialogCount: 0,
      expectedDialogTexts: [] as string[],
      scenario: "no import source is readable",
    },
    {
      capabilities: { importAwsReadable: false, importRcloneReadable: true },
      expectedCandidateCalls: 1,
      expectedDialogCount: 1,
      expectedDialogTexts: [
        "No importable profiles found",
        "AWS CLI unavailable",
        "rclone available",
      ],
      scenario: "only rclone import is readable",
    },
  ])(
    "handles native connection import when $scenario",
    async ({ capabilities, expectedCandidateCalls, expectedDialogCount, expectedDialogTexts }) => {
      const importCandidates = vi.fn(async () => []);
      const { api } = await renderWithMockApi({ capabilities, api: { importCandidates } });
      await screen.findByText("manifest.json");

      await emitNativeMenuCommand(api, "import-connections");
      await nextTick();

      await waitFor(() =>
        expect(api.importCandidates).toHaveBeenCalledTimes(expectedCandidateCalls),
      );
      await waitFor(() =>
        expect(screen.queryAllByRole("dialog", { name: "Import Connections" })).toHaveLength(
          expectedDialogCount,
        ),
      );
      for (const text of expectedDialogTexts) {
        expect(
          within(screen.getByRole("dialog", { name: "Import Connections" })).getByText(text),
        ).toBeInTheDocument();
      }
    },
  );

  it("runs browser history commands from the native menu", async () => {
    const listPrefix = makeSingleItemListPrefix();
    const { api } = await renderWithMockApi({
      state: {
        prefix: "database/",
        historyBack: [{ connectionId, bucket: "example-backups", prefix: "" }],
        historyForward: [{ connectionId, bucket: "example-backups", prefix: "logs/" }],
      },
      api: { listPrefix },
    });
    await screen.findByText("item.txt");
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({ prefix: "database/", loaded: true }),
      ),
    );
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();

    await emitNativeMenuCommand(api, "back");
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          prefix: "",
          historyBack: [],
          historyForward: [
            { connectionId, bucket: "example-backups", prefix: "logs/" },
            { connectionId, bucket: "example-backups", prefix: "database/" },
          ],
        }),
      ),
    );
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({ bucket: "example-backups", prefix: "" }),
      ),
    );

    listPrefix.mockClear();
    await emitNativeMenuCommand(api, "forward");
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          prefix: "database/",
          historyBack: [{ connectionId, bucket: "example-backups", prefix: "" }],
          historyForward: [{ connectionId, bucket: "example-backups", prefix: "logs/" }],
        }),
      ),
    );
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({ bucket: "example-backups", prefix: "database/" }),
      ),
    );

    listPrefix.mockClear();
    await emitNativeMenuCommand(api, "up");
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          prefix: "",
          historyBack: [
            { connectionId, bucket: "example-backups", prefix: "" },
            { connectionId, bucket: "example-backups", prefix: "database/" },
          ],
          historyForward: [],
        }),
      ),
    );
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({ bucket: "example-backups", prefix: "" }),
      ),
    );
  });

  it("runs selection, rename, and delete actions from the native menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");

    await selectManifest(user);
    await waitFor(() =>
      expect(api.setNativeMenuState).toHaveBeenLastCalledWith(
        expect.objectContaining({
          objectContextFocused: true,
          selectedRowCount: 1,
        }),
      ),
    );

    await user.click(screen.getByRole("textbox", { name: "Path or S3 URI" }));
    await waitFor(() =>
      expect(api.setNativeMenuState).toHaveBeenLastCalledWith(
        expect.objectContaining({
          objectContextFocused: false,
          selectedRowCount: 1,
        }),
      ),
    );

    await selectManifest(user);
    vi.mocked(api.updateTab).mockClear();

    await emitNativeMenuCommand(api, "copy-key");
    expect(writeText).toHaveBeenLastCalledWith("manifest.json");

    await emitNativeMenuCommand(api, "copy-uri");
    expect(writeText).toHaveBeenLastCalledWith("s3://example-backups/manifest.json");

    await emitNativeMenuCommand(api, "rename-selection");
    const renameDialog = await screen.findByRole("dialog", { name: "Rename File" });
    await user.click(within(renameDialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Rename File" })).not.toBeInTheDocument(),
    );

    await emitNativeMenuCommand(api, "delete-selection");
    const deleteDialog = await screen.findByRole("alertdialog", { name: "Delete" });
    expect(
      within(deleteDialog).getByText("Review the captured delete request."),
    ).toBeInTheDocument();
    expect(api.startDelete).not.toHaveBeenCalled();
    await user.click(within(deleteDialog).getByLabelText("Cancel delete"));
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog", { name: "Delete" })).not.toBeInTheDocument(),
    );

    await emitNativeMenuCommand(api, "select-all");
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/", "manifest.json", "README.md"],
          selectedRowIds: ["prefix:configs/", "object:manifest.json", "object:README.md"],
        }),
      ),
    );

    await emitNativeMenuCommand(api, "download");
    expect(await screen.findByLabelText("Download destination")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByLabelText("Download destination")).not.toBeInTheDocument(),
    );

    vi.mocked(api.listPrefix).mockClear();
    await emitNativeMenuCommand(api, "refresh");
    await waitFor(() =>
      expect(api.listPrefix).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "example-backups",
          prefix: "",
        }),
      ),
    );

    await emitNativeMenuCommand(api, "edit-connection");
    const connectionDialog = await screen.findByRole("dialog", { name: "Edit Connection" });
    expect(within(connectionDialog).getByLabelText("Display name")).toHaveValue("AWS");
  });
});
