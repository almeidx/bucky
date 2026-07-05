/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  installAppTestHooks,
  nextTick,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";

describe("download request stored-default failure flow", () => {
  installAppTestHooks();

  it("opens download options when the stored-default target check fails", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      config: { defaultDownloadDirectory: "/tmp/default-downloads" },
      api: {
        localPathExists: vi.fn(async () => {
          throw new Error("Path probe unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await selectManifest(user);

      await user.click(screen.getByLabelText("Download"));

      await waitFor(() =>
        expect(api.localPathExists).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json"),
      );
      expect(
        await screen.findByText("Download target check failed: Path probe unavailable."),
      ).toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: "Download dialog" })).toBeInTheDocument();
      expect(screen.getByLabelText("Download destination")).toHaveValue("/tmp/default-downloads");
      expect(screen.getByLabelText("Local conflict policy")).toHaveValue("rename");
      expect(api.startDownload).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("surfaces stored-default download start failures without unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      config: { defaultDownloadDirectory: "/tmp/default-downloads" },
      api: {
        startDownload: vi.fn(async () => {
          throw new Error("Download queue unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await selectManifest(user);

      await user.click(screen.getByLabelText("Download"));

      await waitFor(() =>
        expect(api.localPathExists).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json"),
      );
      await waitFor(() =>
        expect(api.startDownload).toHaveBeenCalledWith({
          connectionId,
          bucket: "example-backups",
          keys: ["manifest.json"],
          prefixes: [],
          destination: "/tmp/default-downloads",
          destinationKind: "directory",
          conflictPolicy: "ask",
        }),
      );
      expect(
        await screen.findByText("Download start failed: Download queue unavailable."),
      ).toBeInTheDocument();
      expect(screen.queryByRole("dialog", { name: "Download dialog" })).not.toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
