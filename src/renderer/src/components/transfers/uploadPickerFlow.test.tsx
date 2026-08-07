/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks } from "../../test/appTestHarness.js";
import { renderUploadReady, uploadDialogName } from "./uploadFlowTestHelpers.js";

describe("upload picker flow", () => {
  installAppTestHooks();

  it("ignores upload picker selections with no usable local paths", async () => {
    const chooseUploadPaths = vi.fn(async () => ["", " ", "\t"]);
    const { api, user } = await renderUploadReady({
      api: {
        chooseUploadPaths,
      },
    });

    await user.click(screen.getByLabelText("Upload files or folders"));

    await waitFor(() => expect(chooseUploadPaths).toHaveBeenCalledOnce());
    expect(api.startUpload).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: uploadDialogName })).not.toBeInTheDocument();
    expect(screen.queryByText("Upload queued.")).not.toBeInTheDocument();
  });

  it("caps long upload path previews with a remaining item count", async () => {
    const chooseUploadPaths = vi.fn(async () => [
      "/tmp/site/root",
      "/tmp/site/assets",
      "/tmp/site/README.md",
      "/tmp/site/package.json",
      "/tmp/site/src",
      "/tmp/site/tests",
      "/tmp/site/docs",
      "/tmp/site/fixtures",
    ]);
    const { user } = await renderUploadReady({
      api: {
        chooseUploadPaths,
      },
    });

    await user.click(screen.getByLabelText("Upload files or folders"));
    const dialog = await screen.findByRole("dialog", { name: uploadDialogName });

    expect(within(dialog).getByText(/8 local items/u)).toBeInTheDocument();
    expect(within(dialog).getByText("/tmp/site/root")).toBeInTheDocument();
    expect(within(dialog).getByText("/tmp/site/tests")).toBeInTheDocument();
    expect(within(dialog).getByText("2 more item(s)")).toBeInTheDocument();
    expect(within(dialog).queryByText("/tmp/site/docs")).not.toBeInTheDocument();
    expect(within(dialog).queryByText("/tmp/site/fixtures")).not.toBeInTheDocument();
  });
});
