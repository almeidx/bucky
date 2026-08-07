/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, nextTick, renderWithMockApi } from "../../test/appTestHarness.js";
import {
  chooseDownloadDestination,
  downloadDialogName,
  expectManifestDownloadStarted,
  openManifestDownloadDialog,
  submitDownload,
} from "./downloadRequestFlowTestHelpers.js";

describe("download request manual submit flow", () => {
  installAppTestHooks();

  it("surfaces download dialog start failures without closing the dialog", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        startDownload: vi.fn(async () => {
          throw new Error("Download queue unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      const dialog = await openManifestDownloadDialog(user);
      await chooseDownloadDestination(user);
      await user.selectOptions(screen.getByLabelText("Local conflict policy"), "overwrite");
      await submitDownload(user);

      await expectManifestDownloadStarted(api, {
        destination: "/tmp/bucky-downloads",
        conflictPolicy: "overwrite",
      });
      expect(await within(dialog).findByRole("alert", { name: "Action failed" })).toHaveTextContent(
        "Download start failed: Download queue unavailable.",
      );
      expect(screen.getByRole("dialog", { name: downloadDialogName })).toBeInTheDocument();
      expect(screen.getByLabelText("Download destination")).toHaveValue("/tmp/bucky-downloads");
      expect(screen.getByLabelText("Start download")).toBeEnabled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("uses a manually typed one-off download destination without storing it", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await openManifestDownloadDialog(user);
    await user.clear(screen.getByLabelText("Download destination"));
    await user.type(screen.getByLabelText("Download destination"), "/tmp/one-off-downloads");
    await user.click(
      screen.getByRole("checkbox", { name: "Remember as default download directory" }),
    );
    await user.selectOptions(screen.getByLabelText("Local conflict policy"), "overwrite");
    await submitDownload(user);

    await expectManifestDownloadStarted(api, {
      destination: "/tmp/one-off-downloads",
      conflictPolicy: "overwrite",
    });
    expect(api.chooseDirectory).not.toHaveBeenCalled();
    expect(api.setDownloadPreferences).not.toHaveBeenCalled();
  });
});
