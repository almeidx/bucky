/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { makeObjectRow } from "../../../../shared/modelObjectRows.js";
import {
  connectionId,
  emitNativeMenuCommand,
  installAppTestHooks,
  nextTick,
  renderWithMockApi,
  runPaletteCommand,
} from "../../test/appTestHarness.js";
import {
  commandPaletteResults,
  expectCommandPaletteClosed,
  openCommandPaletteWithControlK,
  openCommandPaletteWithMetaK,
} from "./commandPaletteFlowTestHelpers.js";

describe("command palette flow", () => {
  installAppTestHooks();

  it.each([
    { openPalette: openCommandPaletteWithControlK, shortcut: "Ctrl-K" },
    { openPalette: openCommandPaletteWithMetaK, shortcut: "Meta-K" },
  ])("opens the command palette with $shortcut", async ({ openPalette }) => {
    await renderWithMockApi();
    const user = userEvent.setup();

    const input = await openPalette(user);

    expect(input).toHaveFocus();
    expect(
      within(screen.getByRole("dialog", { name: "Command palette" })).getByRole("button", {
        name: "Close dialog",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Refresh")).toBeInTheDocument();
    expect(screen.getByText("Edit Active Connection")).toBeInTheDocument();
    expect(screen.getByText("Test Active Connection")).toBeInTheDocument();
    expect(screen.getByText("Select All Loaded")).toBeInTheDocument();
    expect(screen.queryByText("Download Selection")).not.toBeInTheDocument();
    expect(screen.queryByText("Copy Keys")).not.toBeInTheDocument();
  });

  it("keeps keyboard and native workspace shortcuts out of an open dialog", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await emitNativeMenuCommand(api, "new-connection");
    const dialog = await screen.findByRole("dialog", { name: "New Connection" });
    const cancelButton = within(dialog).getByRole("button", { name: "Cancel" });
    cancelButton.focus();
    vi.mocked(api.closeTab).mockClear();

    await user.keyboard("{Control>}k{/Control}");
    await user.keyboard("{Control>}w{/Control}");
    await emitNativeMenuCommand(api, "command-palette");
    await emitNativeMenuCommand(api, "close-tab");
    await nextTick();

    expect(dialog).toBeInTheDocument();
    expect(cancelButton).toHaveFocus();
    expect(screen.queryByRole("combobox", { name: "Command palette" })).not.toBeInTheDocument();
    expect(api.closeTab).not.toHaveBeenCalled();
  });

  it("keeps keyboard and native workspace shortcuts out of an open dropdown menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: /^Theme:/ }));
    const menu = await screen.findByRole("menu");

    await user.keyboard("{Control>}k{/Control}");
    await emitNativeMenuCommand(api, "command-palette");
    await nextTick();

    expect(menu).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Command palette" })).not.toBeInTheDocument();
  });

  it("runs workspace commands from the command palette", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await runPaletteCommand(user, "Focus Path Bar", "focus");
    expect(screen.getByRole("textbox", { name: "Path or S3 URI" })).toHaveFocus();

    await runPaletteCommand(user, "Hide Inspector", "inspector");
    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ inspectorOpen: false }),
      ),
    );

    await runPaletteCommand(user, "Hide Activity", "activity");
    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ transferDrawerOpen: false }),
      ),
    );
    await waitFor(() =>
      expect(screen.queryByRole("region", { name: "Activity" })).not.toBeInTheDocument(),
    );

    const pathInput = screen.getByRole("textbox", { name: "Path or S3 URI" });
    pathInput.focus();
    await runPaletteCommand(user, "Show Activity", "activity");
    await waitFor(() => expect(screen.getByRole("region", { name: "Activity" })).toBeVisible());
    expect(pathInput).toHaveFocus();

    await runPaletteCommand(user, "Open Diagnostics", "diagnostics");
    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ diagnosticsOpen: true }),
      ),
    );
    const diagnostics = await screen.findByRole("dialog", { name: "Diagnostics" });
    expect(diagnostics).toBeInTheDocument();
    expect(within(diagnostics).getByRole("switch", { name: "Verbose logging" })).toHaveFocus();
    await user.click(within(diagnostics).getByRole("button", { name: "Close" }));
    await waitFor(() =>
      expect(api.setLayout).toHaveBeenLastCalledWith(
        expect.objectContaining({ diagnosticsOpen: false }),
      ),
    );
    await waitFor(() => {
      const closedDiagnostics = screen.queryByLabelText("Diagnostics");
      expect(closedDiagnostics?.hasAttribute("data-closed") ?? true).toBe(true);
    });
    expect(screen.getByRole("textbox", { name: "Path or S3 URI" })).toHaveFocus();

    vi.mocked(api.updateTab).mockClear();
    await runPaletteCommand(user, "New Tab", "new tab");
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          loaded: false,
          prefix: "",
        }),
      ),
    );
    const newTab = vi.mocked(api.updateTab).mock.calls.at(-1)?.[0];
    expect(newTab).toBeDefined();

    vi.mocked(api.closeTab).mockClear();
    await runPaletteCommand(user, "Close Tab", "close tab");
    await waitFor(() => expect(api.closeTab).toHaveBeenLastCalledWith(newTab!.id));
  });

  it("refreshes the active prefix from the command palette", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.listPrefix).mockClear();

    await openCommandPaletteWithControlK(user);
    await user.click(commandPaletteResults().getByRole("option", { name: "Refresh" }));

    await waitFor(() =>
      expect(api.listPrefix).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "example-backups",
          prefix: "",
          requestId: expect.stringMatching(/^prefix-/u),
        }),
      ),
    );
    await expectCommandPaletteClosed();
  });

  it("runs direct path jumps from command palette path results", async () => {
    const directJump = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "configs/",
      treatedAs: "prefix" as const,
      rows: {
        bucket: "example-backups",
        prefix: "configs/",
        rows: [
          makeObjectRow({
            key: "configs/app.json",
            prefix: "configs/",
            type: "object",
            size: 128,
          }),
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      },
    }));
    const { api } = await renderWithMockApi({ api: { directJump } });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    const input = await openCommandPaletteWithControlK(user);
    await user.type(input, "configs/");
    await user.click(screen.getByRole("option", { name: "Jump to Path: configs/" }));

    await waitFor(() =>
      expect(api.directJump).toHaveBeenCalledWith(connectionId, "example-backups", "configs/"),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          bucket: "example-backups",
          prefix: "configs/",
          selectedKeys: [],
        }),
      ),
    );
    expect(await screen.findByText("app.json")).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("configs/");
    await expectCommandPaletteClosed();
  });

  it("opens the new and active connection editors from the command palette", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const opener = await screen.findByRole("textbox", { name: "Path or S3 URI" });
    opener.focus();

    await user.keyboard("{Control>}k{/Control}");
    await user.click(screen.getByRole("option", { name: "New Connection" }));

    const newDialog = within(await screen.findByRole("dialog", { name: "New Connection" }));
    expect(newDialog.getByRole("heading", { name: "New Connection" })).toBeInTheDocument();
    const displayName = newDialog.getByLabelText("Display name");
    expect(displayName).toHaveValue("");
    await waitFor(() => expect(displayName).toHaveFocus());
    expect(newDialog.getByLabelText("Provider")).toHaveValue("custom");
    expect(newDialog.getByLabelText("Endpoint URL")).toHaveValue("");
    expect(newDialog.getByLabelText("Region")).toHaveValue("us-east-1");

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "New Connection" })).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(opener).toHaveFocus());

    await user.keyboard("{Control>}k{/Control}");
    await user.click(screen.getByRole("option", { name: "Edit Active Connection" }));

    const editDialog = within(await screen.findByRole("dialog", { name: "Edit Connection" }));
    expect(editDialog.getByRole("heading", { name: "Edit Connection" })).toBeInTheDocument();
    expect(editDialog.getByLabelText("Display name")).toHaveValue("AWS");
    expect(editDialog.getByLabelText("Provider")).toHaveValue("aws-s3");
    expect(editDialog.getByLabelText("Endpoint URL")).toHaveValue("https://s3.amazonaws.com");
    expect(editDialog.getByLabelText("Region")).toHaveValue("us-east-1");
    expect(api.testConnection).not.toHaveBeenCalled();
  });

  it("runs provider import and bucket refresh commands from the palette", async () => {
    const listBuckets = vi.fn(async () => [
      { name: "example-backups", status: "verified" as const, manuallyPinned: false },
      { name: "logs", status: "verified" as const, manuallyPinned: false },
    ]);
    const importCandidates = vi.fn(async () => []);
    const { api } = await renderWithMockApi({ api: { importCandidates, listBuckets } });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.listBuckets).mockClear();

    await runPaletteCommand(user, "Import Connections", "import");

    await waitFor(() => expect(api.importCandidates).toHaveBeenCalledOnce());
    await user.click(await screen.findByRole("button", { name: "Cancel" }));

    const bucketInput = await openCommandPaletteWithControlK(user);
    await user.type(bucketInput, "Bucket");
    const bucketCommands = commandPaletteResults();
    expect(bucketInput).toHaveValue("Bucket");
    expect(bucketCommands.getByRole("option", { name: "Add Manual Bucket" })).toBeInTheDocument();
    expect(bucketCommands.getByRole("option", { name: "Open Bucket: logs" })).toBeInTheDocument();
    vi.mocked(api.listPrefix).mockClear();
    await user.click(bucketCommands.getByRole("option", { name: "Refresh Buckets" }));

    await waitFor(() => expect(api.listBuckets).toHaveBeenLastCalledWith(connectionId));
    await expectCommandPaletteClosed();
    expect(api.listPrefix).not.toHaveBeenCalled();
  });

  it("shows the current theme and runs direct theme commands by pointer and keyboard", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    const themeInput = await openCommandPaletteWithControlK(user);
    await user.type(themeInput, "Theme");
    const results = commandPaletteResults();
    expect(results.getByRole("option", { name: "Use System Theme" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(results.getByRole("option", { name: "Use System Theme" })).toHaveAttribute(
      "data-checked",
      "true",
    );
    expect(results.getByRole("option", { name: "Use Light Theme" })).not.toHaveAttribute(
      "aria-current",
    );
    await user.click(results.getByRole("option", { name: "Use Dark Theme" }));

    await expectCommandPaletteClosed();
    expect(await screen.findByRole("button", { name: "Theme: Dark" })).toBeInTheDocument();

    const lightThemeInput = await openCommandPaletteWithControlK(user);
    await user.type(lightThemeInput, "Light Theme");
    await user.keyboard("{Enter}");

    await expectCommandPaletteClosed();
    expect(await screen.findByRole("button", { name: "Theme: Light" })).toBeInTheDocument();
  });
});
