/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { makeObjectRow } from "../../../../shared/model.js";
import { connectionId, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import {
  commandPaletteResults,
  expectCommandPaletteClosed,
  openCommandPaletteWithControlK,
} from "./commandPaletteFlowTestHelpers.js";

describe("command palette prefix actions flow", () => {
  installAppTestHooks();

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
});
