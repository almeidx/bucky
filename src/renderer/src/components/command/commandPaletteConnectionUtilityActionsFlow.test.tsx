/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
  runPaletteCommand,
} from "../../test/appTestHarness.js";
import {
  commandPaletteResults,
  expectCommandPaletteClosed,
  openCommandPaletteWithControlK,
} from "./commandPaletteFlowTestHelpers.js";

describe("command palette connection utility actions flow", () => {
  installAppTestHooks();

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
});
