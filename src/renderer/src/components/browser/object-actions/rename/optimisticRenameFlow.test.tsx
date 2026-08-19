/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { connectionId, installAppTestHooks } from "../../../../test/appTestHarness.js";
import {
  clearRenameMocks,
  destinationObjectRow,
  findObjectList,
  openRenameFileDialogWithF2,
  renameFileDialogName,
  renderSingleFileRenameRows,
  selectSourceRow,
  sourceObjectRow,
  submitRenameFile,
  typeRenameTarget,
} from "./objectSingleFileRenameFlowTestHelpers.js";

const loadedDestinationCases = [
  {
    policy: "cancel",
    expectedSourceRows: 1,
    expectedDestinationRows: 1,
    expectedSelection: undefined,
    expectedStatus: "Rename queued; destination already loaded.",
  },
  {
    policy: "overwrite",
    expectedSourceRows: 0,
    expectedDestinationRows: 1,
    expectedSelection: expect.objectContaining({
      selectedKeys: ["api/schema.json"],
      selectedRowIds: ["object:api/schema.json"],
    }),
    expectedStatus: "Rename queued; updated loaded row.",
  },
] as const;

describe("optimistic rename flow", () => {
  installAppTestHooks();

  it.each(loadedDestinationCases)(
    "applies the $policy conflict policy when the single-file rename destination is loaded",
    async ({
      policy,
      expectedSourceRows,
      expectedDestinationRows,
      expectedSelection,
      expectedStatus,
    }) => {
      const { api } = await renderSingleFileRenameRows([sourceObjectRow(), destinationObjectRow()]);
      const user = userEvent.setup();

      const objectList = await findObjectList();
      await selectSourceRow(user, objectList);
      clearRenameMocks(api);

      const dialog = await openRenameFileDialogWithF2(user);
      await typeRenameTarget(user, dialog, "schema.json");
      await user.selectOptions(within(dialog).getByLabelText("Remote conflict policy"), policy);
      await submitRenameFile(user, dialog);

      await waitFor(() =>
        expect(api.startRename).toHaveBeenCalledWith(
          connectionId,
          expect.objectContaining({
            remoteConflictPolicy: policy,
            items: [
              expect.objectContaining({
                sourceKey: "api/meta.json",
                destinationKey: "api/schema.json",
              }),
            ],
          }),
        ),
      );
      await waitFor(() => expect(screen.getByText(expectedStatus)).toBeInTheDocument());
      await waitFor(() =>
        expect(vi.mocked(api.updateTab).mock.lastCall?.[0]).toEqual(expectedSelection),
      );
      expect(within(objectList).queryAllByRole("rowheader", { name: "meta.json" })).toHaveLength(
        expectedSourceRows,
      );
      expect(within(objectList).queryAllByRole("rowheader", { name: "schema.json" })).toHaveLength(
        expectedDestinationRows,
      );
      expect(screen.queryByRole("dialog", { name: renameFileDialogName })).not.toBeInTheDocument();
    },
  );

  it("updates open inspector details after an optimistic single-file rename", async () => {
    const { api } = await renderSingleFileRenameRows([sourceObjectRow()], {
      headObject: vi.fn(async (_connectionId, bucket, key) => ({
        bucket,
        key,
        escapedKey: key,
        s3Uri: `s3://${bucket}/${key}`,
        size: 42,
        lastModified: "2026-06-05T03:15:00.000Z",
        etag: "etag-meta",
        checksum: {},
        storageClass: "STANDARD",
        contentType: "application/json",
        contentDisposition: "",
        contentEncoding: "",
        cacheControl: "",
        metadata: {},
        detectedRegion: "us-east-1",
      })),
    });
    const user = userEvent.setup();

    const objectList = await findObjectList();
    await selectSourceRow(user, objectList);
    const inspectorPane = document.querySelector(".inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    const inspectorView = within(inspectorPane as HTMLElement);
    await user.click(inspectorView.getByRole("button", { name: "Object address" }));
    expect(
      await inspectorView.findByText("s3://example-backups/api/meta.json"),
    ).toBeInTheDocument();
    clearRenameMocks(api);

    const dialog = await openRenameFileDialogWithF2(user);
    await typeRenameTarget(user, dialog, "schema.json");
    await submitRenameFile(user, dialog);

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          items: [
            expect.objectContaining({
              sourceKey: "api/meta.json",
              destinationKey: "api/schema.json",
            }),
          ],
        }),
      ),
    );
    expect(await inspectorView.findByRole("heading", { name: "schema.json" })).toBeInTheDocument();
    await user.click(inspectorView.getByRole("button", { name: "Object address" }));
    expect(
      await inspectorView.findByText("s3://example-backups/api/schema.json"),
    ).toBeInTheDocument();
    expect(inspectorView.queryByText("s3://example-backups/api/meta.json")).not.toBeInTheDocument();
    expect(inspectorView.getAllByText("api/schema.json").length).toBeGreaterThan(1);
  });

  it("keeps renamed rows visible when single-file selection cleanup persistence fails", async () => {
    const { api } = await renderSingleFileRenameRows([sourceObjectRow()]);
    const user = userEvent.setup();

    const objectList = await findObjectList();
    await selectSourceRow(user, objectList);
    clearRenameMocks(api);

    const dialog = await openRenameFileDialogWithF2(user);
    await typeRenameTarget(user, dialog, "schema.json");
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    await submitRenameFile(user, dialog);

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          items: [
            expect.objectContaining({
              sourceKey: "api/meta.json",
              destinationKey: "api/schema.json",
            }),
          ],
        }),
      ),
    );
    expect(
      await within(objectList).findByRole("rowheader", { name: "schema.json" }),
    ).toBeInTheDocument();
    expect(
      within(objectList).queryByRole("rowheader", { name: "meta.json" }),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByText(
        "Rename queued, but selection cleanup failed: State store unavailable.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: renameFileDialogName })).not.toBeInTheDocument();
  });
});
