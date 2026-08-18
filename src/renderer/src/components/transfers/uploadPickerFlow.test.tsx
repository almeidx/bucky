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
    const chooseUploadPaths = vi.fn(async () => [
      { path: "", kind: "file" as const },
      { path: " ", kind: "directory" as const },
      { path: "\t", kind: "file" as const },
    ]);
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
      { path: "/tmp/site/root", kind: "directory" as const },
      { path: "/tmp/site/assets", kind: "directory" as const },
      { path: "/tmp/site/README.md", kind: "file" as const },
      { path: "/tmp/site/package.json", kind: "file" as const },
      { path: "/tmp/site/src", kind: "directory" as const },
      { path: "/tmp/site/tests", kind: "directory" as const },
      { path: "/tmp/site/docs", kind: "directory" as const },
      { path: "/tmp/site/fixtures", kind: "directory" as const },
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
