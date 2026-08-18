/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  emitNativeMenuCommand,
  installAppTestHooks,
  renderWithMockApi,
  runPaletteCommand,
} from "../../test/appTestHarness.js";
import { renderUploadReady, uploadDialogName } from "./uploadFlowTestHelpers.js";

describe("upload entrypoint flow", () => {
  installAppTestHooks();

  it("opens upload dialogs from keyboard, native menu, and command palette commands", async () => {
    const chooseUploadPaths = vi.fn(async () => [
      { path: "/tmp/site", kind: "directory" as const },
    ]);
    const { api, user } = await renderUploadReady({
      api: {
        chooseUploadPaths,
      },
    });

    screen.getByLabelText("Object list").focus();
    await user.keyboard("{Control>}u{/Control}");
    expect(await screen.findByRole("dialog", { name: uploadDialogName })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: uploadDialogName })).not.toBeInTheDocument(),
    );

    await emitNativeMenuCommand(api, "upload");
    expect(await screen.findByRole("dialog", { name: uploadDialogName })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: uploadDialogName })).not.toBeInTheDocument(),
    );

    await runPaletteCommand(user, "Upload Files or Folders", "upload");
    const dialog = await screen.findByRole("dialog", { name: uploadDialogName });
    expect(within(dialog).getByText("/tmp/site")).toBeInTheDocument();
    expect(chooseUploadPaths).toHaveBeenCalledTimes(3);
  });

  it("does not open upload dialogs from Ctrl+U while editing text", async () => {
    const chooseUploadPaths = vi.fn(async () => [
      { path: "/tmp/site", kind: "directory" as const },
    ]);
    await renderWithMockApi({
      api: {
        chooseUploadPaths,
      },
    });
    const user = userEvent.setup();
    const pathInput = await screen.findByRole("textbox", { name: "Path or S3 URI" });

    await user.click(pathInput);
    await user.keyboard("{Control>}u{/Control}");

    expect(pathInput).toHaveFocus();
    expect(chooseUploadPaths).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: uploadDialogName })).not.toBeInTheDocument();
  });

  it("ignores upload commands when the active tab has no bucket target", async () => {
    const chooseUploadPaths = vi.fn(async () => [
      { path: "/tmp/site", kind: "directory" as const },
    ]);
    const { api } = await renderWithMockApi({
      state: {
        connectionId: undefined,
        bucket: undefined,
        loaded: false,
      },
      api: {
        chooseUploadPaths,
      },
    });

    await screen.findByLabelText("Activate tab New tab");
    await emitNativeMenuCommand(api, "upload");

    expect(chooseUploadPaths).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: uploadDialogName })).not.toBeInTheDocument();
  });
});
