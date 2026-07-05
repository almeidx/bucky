/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, nextTick, renderWithMockApi } from "../../test/appTestHarness.js";
import {
  chooseDownloadDestination,
  downloadDialogName,
  openManifestDownloadDialog,
  submitDownload,
} from "./downloadRequestFlowTestHelpers.js";

describe("download request destination failure flow", () => {
  installAppTestHooks();

  it("surfaces download directory picker failures without closing the dialog", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        chooseDirectory: vi.fn(async () => {
          throw new Error("Portal picker unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await openManifestDownloadDialog(user);
      await chooseDownloadDestination(user);

      expect(
        await screen.findByText(
          "Download destination selection failed: Portal picker unavailable.",
        ),
      ).toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: downloadDialogName })).toBeInTheDocument();
      expect(screen.getByLabelText("Download destination")).toHaveValue("");
      expect(api.setDownloadPreferences).not.toHaveBeenCalled();
      expect(api.startDownload).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("surfaces start-time download picker failures without starting a transfer", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        chooseDirectory: vi.fn(async () => {
          throw new Error("Portal picker unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await openManifestDownloadDialog(user);
      await submitDownload(user);

      expect(
        await screen.findByText(
          "Download destination selection failed: Portal picker unavailable.",
        ),
      ).toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: downloadDialogName })).toBeInTheDocument();
      expect(screen.getByLabelText("Download destination")).toHaveValue("");
      expect(api.startDownload).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
