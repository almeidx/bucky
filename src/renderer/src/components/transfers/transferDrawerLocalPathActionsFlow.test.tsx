/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { NormalizedError, OperationId, TransferId } from "../../../../shared/types.js";
import { connectionId, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("transfer drawer local path actions flow", () => {
  installAppTestHooks();

  it("offers completed download open, reveal, and copy path actions", async () => {
    const { api } = await renderWithMockApi({
      transfers: [
        {
          id: "transfer_done" as TransferId,
          operationId: "op_done" as OperationId,
          kind: "download",
          status: "succeeded",
          connectionId,
          bucket: "example-backups",
          key: "manifest.json",
          destination: "/tmp/default-downloads/manifest.json",
          bytesDone: 3481,
          bytesTotal: 3481,
          attempts: 1,
          message: "Download complete.",
        },
      ],
    });
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");

    await user.click(await screen.findByRole("button", { name: "Toggle recent transfers (1)" }));
    await screen.findByLabelText("Reveal manifest.json");
    await user.click(screen.getByLabelText("Reveal manifest.json"));
    await user.click(screen.getByLabelText("Open manifest.json"));
    await user.click(screen.getByLabelText("Copy local path for manifest.json"));

    expect(api.revealPath).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json");
    expect(api.openPath).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json");
    expect(writeText).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json");
  });

  it("surfaces completed download local action failures", async () => {
    const openPath = vi.fn(async () => {
      throw {
        category: "access-denied",
        title: "Open blocked",
        message: "Portal denied local file access.",
        hint: "Allow desktop portal access for the selected path.",
      } satisfies NormalizedError;
    });
    const revealPath = vi.fn(async () => {
      throw "Portal request failed.";
    });
    await renderWithMockApi({
      api: {
        openPath,
        revealPath,
      },
      transfers: [
        {
          id: "transfer_done" as TransferId,
          operationId: "op_done" as OperationId,
          kind: "download",
          status: "succeeded",
          connectionId,
          bucket: "example-backups",
          key: "manifest.json",
          destination: "/tmp/default-downloads/manifest.json",
          bytesDone: 3481,
          bytesTotal: 3481,
          attempts: 1,
          message: "Download complete.",
        },
      ],
    });
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(
      new Error("Clipboard denied."),
    );

    await user.click(await screen.findByRole("button", { name: "Toggle recent transfers (1)" }));
    await screen.findByLabelText("Reveal manifest.json");
    await user.click(screen.getByLabelText("Open manifest.json"));

    expect(
      await screen.findByText("Open local path failed: Portal denied local file access."),
    ).toBeInTheDocument();

    await user.click(screen.getByLabelText("Reveal manifest.json"));
    expect(
      await screen.findByText("Reveal local path failed: Portal request failed."),
    ).toBeInTheDocument();

    await user.click(screen.getByLabelText("Copy local path for manifest.json"));
    expect(
      await screen.findByText("Copy local path failed: Clipboard denied."),
    ).toBeInTheDocument();
  });
});
