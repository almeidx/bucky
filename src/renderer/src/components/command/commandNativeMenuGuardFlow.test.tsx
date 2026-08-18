/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  emitNativeMenuCommand,
  installAppTestHooks,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("command native menu guard flow", () => {
  installAppTestHooks();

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

  it("ignores unavailable connection import from the native menu", async () => {
    const { api } = await renderWithMockApi({
      capabilities: {
        importAwsReadable: false,
        importRcloneReadable: false,
      },
    });

    await emitNativeMenuCommand(api, "import-connections");

    expect(api.importCandidates).not.toHaveBeenCalled();
  });

  it("runs connection import from the native menu when only rclone import is readable", async () => {
    const importCandidates = vi.fn(async () => []);
    const { api } = await renderWithMockApi({
      capabilities: {
        importAwsReadable: false,
        importRcloneReadable: true,
      },
      api: { importCandidates },
    });
    await screen.findByText("manifest.json");

    await emitNativeMenuCommand(api, "import-connections");

    await waitFor(() => expect(api.importCandidates).toHaveBeenCalledOnce());
    const dialog = await screen.findByRole("dialog", { name: "Import Connections" });
    expect(within(dialog).getByText("No importable profiles found")).toBeInTheDocument();
    expect(within(dialog).getByText("AWS CLI unavailable")).toBeInTheDocument();
    expect(within(dialog).getByText("rclone available")).toBeInTheDocument();
  });
});
