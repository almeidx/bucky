/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { makeObjectRow } from "../../../../shared/modelObjectRows.js";
import {
  connectionId,
  emitNativeMenuCommand,
  installAppTestHooks,
  makeOperationReport,
  renderWithMockApi,
  runPaletteCommand,
} from "../../test/appTestHarness.js";
import { renderUploadReady, uploadDialogName } from "./uploadFlowTestHelpers.js";
import { queueUploadFromToolbar } from "./uploadOptimisticFlowTestHelpers.js";

describe("upload dialog flow", () => {
  installAppTestHooks();

  it("opens an upload dialog from the toolbar and starts an upload", async () => {
    const startUpload = vi.fn(async () => makeOperationReport("op_upload", "upload"));
    const chooseUploadPaths = vi.fn(async () => [
      { path: "/tmp/README.md", kind: "file" as const },
    ]);
    const { api, user } = await renderUploadReady({
      api: {
        chooseUploadPaths,
        startUpload,
      },
    });

    const opener = screen.getByLabelText("Upload files or folders");
    await user.click(opener);
    const dialog = await screen.findByRole("dialog", { name: uploadDialogName });
    expect(within(dialog).getByText(/1 local item/u)).toBeInTheDocument();
    expect(within(dialog).getByText("/tmp/README.md")).toBeInTheDocument();
    expect(within(dialog).getByText("File → s3://example-backups/README.md")).toBeInTheDocument();
    const conflictPolicy = within(dialog).getByLabelText("Remote conflict policy");

    expect(
      within(dialog).getByText("Remote conflict policy", { selector: "label" }),
    ).toHaveAttribute("for", "upload-remote-conflict-policy");
    expect(conflictPolicy).toBeInstanceOf(HTMLSelectElement);
    expect(conflictPolicy).toHaveFocus();
    expect(
      within(dialog).getByText("Existing remote files with the same key are replaced."),
    ).toBeInTheDocument();

    await user.selectOptions(conflictPolicy, "skip");
    expect(
      within(dialog).getByText(
        "Existing remote files are left unchanged; non-conflicting files continue.",
      ),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByLabelText("Start upload"));

    await waitFor(() =>
      expect(startUpload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        prefix: "",
        paths: ["/tmp/README.md"],
        conflictPolicy: "skip",
      }),
    );
    expect(api.chooseUploadPaths).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog", { name: uploadDialogName })).not.toBeInTheDocument();
    expect(screen.getByText("Upload queued.")).toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("adds picker uploads under slash-terminated prefixes optimistically", async () => {
    const startUpload = vi.fn(async () => makeOperationReport("op_upload", "upload"));
    const chooseUploadPaths = vi.fn(async () => [
      { path: "/tmp/uploads/site/", kind: "directory" as const },
    ]);
    const { user } = await renderUploadReady({
      state: { prefix: "configs/" },
      api: {
        chooseUploadPaths,
        startUpload,
        listPrefix: vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
          bucket: request.bucket,
          prefix: request.prefix,
          rows: [
            makeObjectRow({
              key: "configs/app.json",
              prefix: request.prefix,
              type: "object",
              size: 100,
              contentType: "application/json",
            }),
          ],
          isTruncated: false,
          loadedCount: 1,
          statusMessage: "End of prefix.",
        })),
      },
    });
    const objectList = screen.getByRole("grid", { name: "Object list" });
    expect(within(objectList).queryByRole("rowheader", { name: "site" })).toBeNull();

    await queueUploadFromToolbar(user);

    await waitFor(() =>
      expect(startUpload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        prefix: "configs/",
        paths: ["/tmp/uploads/site/"],
        conflictPolicy: "overwrite",
      }),
    );
    expect(chooseUploadPaths).toHaveBeenCalledOnce();
    const siteRow = within(objectList).getByRole("rowheader", { name: "site" }).closest("tr");
    expect(siteRow).not.toBeNull();
    expect(within(siteRow as HTMLElement).getByText("Prefix")).toBeVisible();
    expect(screen.getByText("Upload queued; added 1 loaded row.")).toBeInTheDocument();
  });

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
    expect(within(dialog).getByText(/2 files and 6 folders/u)).toBeInTheDocument();
    expect(within(dialog).getByText("2 additional items not shown.")).toBeInTheDocument();
    expect(within(dialog).queryByText("/tmp/site/docs")).not.toBeInTheDocument();
    expect(within(dialog).queryByText("/tmp/site/fixtures")).not.toBeInTheDocument();
  });

  it("surfaces upload picker failures without opening a dialog", async () => {
    const { api, user } = await renderUploadReady({
      api: {
        chooseUploadPaths: vi.fn(async () => {
          throw new Error("Portal picker unavailable.");
        }),
      },
    });

    await user.click(screen.getByLabelText("Upload files or folders"));

    await waitFor(() => expect(api.chooseUploadPaths).toHaveBeenCalledOnce());
    expect(
      await screen.findByText("Upload file selection failed: Portal picker unavailable."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: uploadDialogName })).toBeNull();
  });

  it("keeps the same target and policy available for retry after upload start failure", async () => {
    const startUpload = vi
      .fn()
      .mockRejectedValueOnce(new Error("Upload queue unavailable."))
      .mockResolvedValueOnce(makeOperationReport("op_upload", "upload"));
    const { api, user } = await renderUploadReady({
      api: {
        chooseUploadPaths: vi.fn(async () => [{ path: "/tmp/site", kind: "directory" as const }]),
        startUpload,
      },
    });

    await user.click(screen.getByLabelText("Upload files or folders"));
    const dialog = await screen.findByRole("dialog", { name: uploadDialogName });
    await user.selectOptions(within(dialog).getByLabelText("Remote conflict policy"), "skip");
    await user.click(within(dialog).getByLabelText("Start upload"));

    await waitFor(() =>
      expect(startUpload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        prefix: "",
        paths: ["/tmp/site"],
        conflictPolicy: "skip",
      }),
    );
    const alert = await within(dialog).findByRole("alert", { name: "Action failed" });
    expect(alert).toHaveTextContent("Upload start failed: Upload queue unavailable.");
    expect(screen.queryByText("Upload queued.")).not.toBeInTheDocument();
    expect(api.chooseUploadPaths).toHaveBeenCalledOnce();
    expect(within(dialog).getByLabelText("Remote conflict policy")).toHaveValue("skip");
    expect(within(dialog).getByLabelText("Remote conflict policy")).toBeEnabled();
    expect(within(dialog).getByLabelText("Start upload")).toHaveFocus();

    await user.click(within(dialog).getByLabelText("Start upload"));

    await waitFor(() => expect(startUpload).toHaveBeenCalledTimes(2));
    expect(startUpload).toHaveBeenLastCalledWith({
      connectionId,
      bucket: "example-backups",
      prefix: "",
      paths: ["/tmp/site"],
      conflictPolicy: "skip",
    });
    expect(screen.queryByRole("dialog", { name: uploadDialogName })).not.toBeInTheDocument();
    expect(api.chooseUploadPaths).toHaveBeenCalledOnce();
  });

  it("shows and blocks duplicate derived upload destinations", async () => {
    const startUpload = vi.fn(async () => makeOperationReport("op_upload", "upload"));
    const { user } = await renderUploadReady({
      state: { prefix: "reports" },
      api: {
        chooseUploadPaths: vi.fn(async () => [
          { path: "/workspace/alpha/report.csv", kind: "file" as const },
          { path: "/workspace/beta/report.csv", kind: "file" as const },
        ]),
        startUpload,
      },
    });

    await user.click(screen.getByLabelText("Upload files or folders"));
    const dialog = await screen.findByRole("dialog", { name: uploadDialogName });
    const alert = within(dialog).getByRole("alert", { name: "Duplicate upload destinations" });

    expect(alert).toHaveTextContent("s3://example-backups/reports/report.csv");
    expect(alert).toHaveTextContent("File: /workspace/alpha/report.csv");
    expect(alert).toHaveTextContent("File: /workspace/beta/report.csv");
    expect(alert).toHaveTextContent(
      "Cancel this review, then select only one local root for each destination.",
    );
    expect(within(dialog).getByLabelText("Start upload")).toBeDisabled();
    expect(within(dialog).getByLabelText("Remote conflict policy")).toBeDisabled();
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus(),
    );
    await user.keyboard("{Enter}");
    expect(startUpload).not.toHaveBeenCalled();
  });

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
