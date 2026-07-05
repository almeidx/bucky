/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, nextTick, renderWithMockApi } from "../../test/appTestHarness.js";
import {
  chooseExactDownloadFile,
  downloadDialogName,
  openManifestDownloadDialog,
} from "./downloadRequestFlowTestHelpers.js";

describe("download request exact-file failure flow", () => {
  installAppTestHooks();

  it("keeps the download dialog in directory mode when exact-file picking is canceled", async () => {
    const { api } = await renderWithMockApi({
      api: {
        chooseSavePath: vi.fn(async () => undefined),
      },
    });
    const user = userEvent.setup();

    await openManifestDownloadDialog(user);
    await chooseExactDownloadFile(user);

    await waitFor(() => expect(api.chooseSavePath).toHaveBeenCalledWith("manifest.json"));
    expect(screen.getByRole("dialog", { name: downloadDialogName })).toBeInTheDocument();
    expect(screen.getByLabelText("Download destination")).toHaveValue("");
    expect(screen.queryByText("Exact file path selected.")).not.toBeInTheDocument();
    expect(screen.queryByText(/Download destination selection failed/u)).not.toBeInTheDocument();
    expect(api.chooseDirectory).not.toHaveBeenCalled();
    expect(api.startDownload).not.toHaveBeenCalled();
  });

  it("surfaces exact-file picker failures without closing the dialog", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        chooseSavePath: vi.fn(async () => {
          throw new Error("Save picker unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await openManifestDownloadDialog(user);
      await chooseExactDownloadFile(user);

      expect(
        await screen.findByText("Download destination selection failed: Save picker unavailable."),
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
