/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { LocalUploadEntry } from "../../../../shared/types.js";
import {
  connectionId,
  installAppTestHooks,
  makeOperationReport,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("upload drop flow", () => {
  installAppTestHooks();

  it("opens an upload dialog when files are dropped on the app shell", async () => {
    const startUpload = vi.fn(async () => makeOperationReport("op_upload", "upload"));
    const droppedFilePaths = vi.fn(async () => [
      { path: "/tmp/app-drop.txt", kind: "file" as const },
    ]);
    const { api } = await renderWithMockApi({
      api: {
        droppedFilePaths,
        startUpload,
      },
    });
    const user = userEvent.setup();
    await screen.findByRole("grid", { name: "Object list" });
    const sidebar = document.querySelector(".sidebar");
    const file = new File(["content"], "app-drop.txt");
    expect(sidebar).toBeInstanceOf(HTMLElement);

    fireEvent.dragOver(sidebar as HTMLElement, {
      dataTransfer: {
        dropEffect: "none",
        files: [file],
        types: ["Files"],
      },
    });
    fireEvent.drop(sidebar as HTMLElement, {
      dataTransfer: {
        files: [file],
        types: ["Files"],
      },
    });

    const dialog = await screen.findByRole("dialog", { name: "Upload" });
    expect(within(dialog).getByText("/tmp/app-drop.txt")).toBeInTheDocument();
    await user.click(within(dialog).getByLabelText("Start upload"));

    await waitFor(() =>
      expect(startUpload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        prefix: "",
        paths: ["/tmp/app-drop.txt"],
        conflictPolicy: "overwrite",
      }),
    );
    expect(droppedFilePaths).toHaveBeenCalledWith([file], []);
    expect(api.chooseUploadPaths).not.toHaveBeenCalled();
  });

  it("opens an upload dialog from dropped files in the current prefix", async () => {
    const startUpload = vi.fn(async () => makeOperationReport("op_upload", "upload"));
    const droppedFilePaths = vi.fn(async () => [
      { path: "/tmp/dropped-file.json", kind: "file" as const },
    ]);
    const { api } = await renderWithMockApi({
      state: { prefix: "configs" },
      api: {
        droppedFilePaths,
        startUpload,
      },
    });
    const user = userEvent.setup();
    const objectList = await screen.findByRole("grid", { name: "Object list" });
    const file = new File(["content"], "dropped-file.json");
    expect(within(objectList).queryByText("dropped-file.json")).not.toBeInTheDocument();

    fireEvent.dragOver(objectList, {
      dataTransfer: {
        dropEffect: "none",
        files: [file],
        types: ["Files"],
      },
    });
    fireEvent.drop(objectList, {
      dataTransfer: {
        files: [file],
        types: ["Files"],
      },
    });

    const dialog = await screen.findByRole("dialog", { name: "Upload" });
    expect(
      within(dialog).getByText("File → s3://example-backups/configs/dropped-file.json"),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByLabelText("Start upload"));

    await waitFor(() =>
      expect(startUpload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        prefix: "configs",
        paths: ["/tmp/dropped-file.json"],
        conflictPolicy: "overwrite",
      }),
    );
    expect(within(objectList).getByText("dropped-file.json")).toBeInTheDocument();
    expect(screen.getByText("Upload queued; added 1 loaded row.")).toBeInTheDocument();
    expect(droppedFilePaths).toHaveBeenCalledWith([file], []);
    expect(api.chooseUploadPaths).not.toHaveBeenCalled();
  });

  it("opens an upload dialog from dropped directory items", async () => {
    const startUpload = vi.fn(async () => makeOperationReport("op_upload", "upload"));
    const droppedDirectory = new File([], "local-site");
    const directoryItem = {
      kind: "file",
      getAsFile: vi.fn(() => droppedDirectory),
    } as unknown as DataTransferItem;
    const droppedFilePaths = vi.fn(async () => [
      { path: "/tmp/local-site", kind: "directory" as const },
    ]);
    const { api } = await renderWithMockApi({
      api: {
        droppedFilePaths,
        startUpload,
      },
    });
    const user = userEvent.setup();
    const objectList = await screen.findByRole("grid", { name: "Object list" });

    fireEvent.dragOver(objectList, {
      dataTransfer: {
        dropEffect: "none",
        files: [],
        items: [directoryItem],
        types: ["Files"],
      },
    });
    fireEvent.drop(objectList, {
      dataTransfer: {
        files: [],
        items: [directoryItem],
        types: ["Files"],
      },
    });

    const dialog = await screen.findByRole("dialog", { name: "Upload" });
    expect(within(dialog).getByText("/tmp/local-site")).toBeInTheDocument();
    await user.click(within(dialog).getByLabelText("Start upload"));

    await waitFor(() =>
      expect(startUpload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        prefix: "",
        paths: ["/tmp/local-site"],
        conflictPolicy: "overwrite",
      }),
    );
    expect(droppedFilePaths).toHaveBeenCalledWith([], [directoryItem]);
    expect(api.chooseUploadPaths).not.toHaveBeenCalled();
    expect(directoryItem.getAsFile).not.toHaveBeenCalled();
    const siteRow = within(objectList).getByRole("rowheader", { name: "local-site" }).closest("tr");
    expect(siteRow).not.toBeNull();
    expect(within(siteRow as HTMLElement).getByText("Prefix")).toBeInTheDocument();
    expect(screen.getByText("Upload queued; added 1 loaded row.")).toBeInTheDocument();
  });

  it.each([
    {
      outcome: "dropped items that do not expose local upload paths",
      fileName: "browser-only.txt",
      droppedFilePaths: () => vi.fn(async () => []),
      status: "Dropped items did not expose local paths for upload.",
    },
    {
      outcome: "dropped upload path inspection failures",
      fileName: "blocked.txt",
      droppedFilePaths: () =>
        vi.fn(async () => {
          throw new Error("Local file access denied.");
        }),
      status: "Dropped upload inspection failed: Local file access denied.",
    },
  ])(
    "reports $outcome without opening a dialog",
    async ({ fileName, droppedFilePaths, status }) => {
      const droppedFilePathsMock = droppedFilePaths();
      await renderWithMockApi({
        api: {
          droppedFilePaths: droppedFilePathsMock,
        },
      });
      const objectList = await screen.findByRole("grid", { name: "Object list" });
      const file = new File(["content"], fileName);

      fireEvent.drop(objectList, {
        dataTransfer: {
          files: [file],
          types: ["Files"],
        },
      });

      expect(droppedFilePathsMock).toHaveBeenCalledWith([file], []);
      expect(await screen.findByText(status)).toBeInTheDocument();
      expect(screen.queryByRole("dialog", { name: "Upload" })).toBeNull();
    },
  );

  it("keeps a newer drop review when an older same-target picker settles later", async () => {
    const picker = Promise.withResolvers<LocalUploadEntry[]>();
    const chooseUploadPaths = vi.fn(() => picker.promise);
    const droppedFilePaths = vi.fn(async () => [
      { path: "/tmp/newer-drop.txt", kind: "file" as const },
    ]);
    await renderWithMockApi({ api: { chooseUploadPaths, droppedFilePaths } });
    const user = userEvent.setup();
    const objectList = await screen.findByRole("grid", { name: "Object list" });

    await user.click(screen.getByLabelText("Upload files or folders"));
    await waitFor(() => expect(chooseUploadPaths).toHaveBeenCalledOnce());
    const file = new File(["content"], "newer-drop.txt");
    fireEvent.drop(objectList, {
      dataTransfer: { files: [file], types: ["Files"] },
    });

    const dialog = await screen.findByRole("dialog", { name: "Upload" });
    expect(within(dialog).getByText("/tmp/newer-drop.txt")).toBeInTheDocument();
    await act(async () => {
      picker.resolve([{ path: "/tmp/older-picker.txt", kind: "file" }]);
      await picker.promise;
    });

    expect(within(dialog).getByText("/tmp/newer-drop.txt")).toBeInTheDocument();
    expect(within(dialog).queryByText("/tmp/older-picker.txt")).not.toBeInTheDocument();
  });
});
